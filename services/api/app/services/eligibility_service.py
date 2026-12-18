"""Explainable deterministic rules-based eligibility engine (Module C)."""

from dataclasses import dataclass
from datetime import date
from typing import Any

ELIGIBILITY_DISCLAIMER = (
    "Indicative rule-based assessment only. CareOS Saathi does not guarantee approval; "
    "final eligibility and benefit sanction decisions rest solely with the designated "
    "government authority."
)


@dataclass(frozen=True)
class EvaluatedSchemeOutput:
    """Structured result of evaluating one scheme for an elder profile and context."""

    result_status: str
    input_snapshot: dict[str, Any]
    matched_rules: list[dict[str, Any]]
    unmet_rules: list[dict[str, Any]]
    missing_inputs: list[str]
    missing_documents: list[str]
    contradictions: list[str]
    rule_sources: list[str]
    disclaimer: str = ELIGIBILITY_DISCLAIMER


def compute_age_years(dob: date | None, *, today: date | None = None) -> int | None:
    """Calculate completed years from a date of birth."""
    if dob is None:
        return None
    ref = today or date.today()
    years = ref.year - dob.year - ((ref.month, ref.day) < (dob.month, dob.day))
    return max(0, years)


def detect_input_contradictions(
    inputs: dict[str, Any],
    *,
    profile_age: int | None,
) -> list[str]:
    """Identify contradictory or implausible applicant inputs before declaring eligibility."""
    contradictions: list[str] = []

    age = inputs.get("age")
    if isinstance(age, int):
        if age < 0 or age > 125:
            contradictions.append("Age value is outside valid human range (0–125).")
        elif profile_age is not None and abs(age - profile_age) > 2:
            contradictions.append(
                f"Entered age ({age}) conflicts with elder profile DOB age ({profile_age})."
            )

    income = inputs.get("annual_income_inr")
    if isinstance(income, int) and income < 0:
        contradictions.append("Annual income cannot be negative.")

    disability = inputs.get("disability_percent")
    if isinstance(disability, int) and (disability < 0 or disability > 100):
        contradictions.append("Disability percentage must be between 0 and 100.")

    bpl_status = inputs.get("bpl_status")
    if bpl_status is True and isinstance(income, int) and income > 500000:
        contradictions.append(
            "Household is marked as BPL while annual income exceeds Rs. 5,00,000; "
            "verify BPL/income status."
        )

    return contradictions


def _evaluate_atomic_predicate(
    operator: str,
    expected: Any,
    actual: Any,
) -> str:
    """Return 'MATCHED', 'UNMET', or 'MISSING_INPUT' for one predicate."""
    if actual is None or (isinstance(actual, str) and not actual.strip()):
        return "MISSING_INPUT"

    if operator == "gte":
        return "MATCHED" if actual >= expected else "UNMET"
    if operator == "lte":
        return "MATCHED" if actual <= expected else "UNMET"
    if operator == "eq":
        left = actual.strip().upper() if isinstance(actual, str) else actual
        right = expected.strip().upper() if isinstance(expected, str) else expected
        return "MATCHED" if left == right else "UNMET"
    if operator == "neq":
        left = actual.strip().upper() if isinstance(actual, str) else actual
        right = expected.strip().upper() if isinstance(expected, str) else expected
        return "MATCHED" if left != right else "UNMET"
    if operator == "in":
        options = expected if isinstance(expected, list) else []
        norm_actual = actual.strip().upper() if isinstance(actual, str) else actual
        norm_opts = [item.strip().upper() if isinstance(item, str) else item for item in options]
        return "MATCHED" if norm_actual in norm_opts else "UNMET"
    if operator == "boolean_true":
        return "MATCHED" if bool(actual) is True else "UNMET"
    if operator == "boolean_false":
        return "MATCHED" if bool(actual) is False else "UNMET"
    return "MISSING_INPUT"


def evaluate_scheme_rules(
    *,
    rules: list[dict[str, Any]],
    required_documents: list[str],
    raw_inputs: dict[str, Any],
    elder_dob: date | None = None,
    uploaded_document_categories: set[str] | None = None,
) -> EvaluatedSchemeOutput:
    """Evaluate structured declarative scheme rules against provided inputs and uploaded docs."""
    normalized_inputs = dict(raw_inputs)
    profile_age = compute_age_years(elder_dob)
    if normalized_inputs.get("age") is None and profile_age is not None:
        normalized_inputs["age"] = profile_age
    if isinstance(normalized_inputs.get("state_code"), str):
        normalized_inputs["state_code"] = normalized_inputs["state_code"].strip().upper()

    available_docs = set(uploaded_document_categories or set()) | set(
        normalized_inputs.get("available_document_categories") or []
    )
    normalized_inputs["available_document_categories"] = sorted(available_docs)

    contradictions = detect_input_contradictions(normalized_inputs, profile_age=profile_age)

    matched_rules: list[dict[str, Any]] = []
    unmet_rules: list[dict[str, Any]] = []
    missing_inputs: list[str] = []
    rule_sources: list[str] = []
    has_mandatory_failure = False
    has_mandatory_missing = False
    has_optional_gap = False

    for rule in rules:
        rule_id = str(rule.get("rule_id", ""))
        field = str(rule.get("field", ""))
        operator = str(rule.get("operator", ""))
        label = str(rule.get("label", ""))
        source = str(rule.get("source", ""))
        mandatory = bool(rule.get("mandatory", True))

        if source and source not in rule_sources:
            rule_sources.append(source)

        if operator == "or_group":
            sub_rules = list(rule.get("sub_rules") or [])
            sub_outcomes: list[tuple[dict[str, Any], str]] = []
            for sub in sub_rules:
                sub_field = str(sub.get("field", ""))
                sub_op = str(sub.get("operator", ""))
                sub_val = sub.get("value")
                outcome = _evaluate_atomic_predicate(
                    sub_op, sub_val, normalized_inputs.get(sub_field)
                )
                sub_outcomes.append((sub, outcome))
                if sub.get("source") and str(sub["source"]) not in rule_sources:
                    rule_sources.append(str(sub["source"]))

            if any(outcome == "MATCHED" for _sub, outcome in sub_outcomes):
                matched_sub = next(sub for sub, out in sub_outcomes if out == "MATCHED")
                matched_rules.append(
                    {
                        "rule_id": rule_id,
                        "field": field,
                        "label": label,
                        "source": source,
                        "mandatory": mandatory,
                        "outcome": "MATCHED",
                        "explanation": (
                            f"Satisfied via alternative condition: {matched_sub.get('label', '')}."
                        ),
                    }
                )
            elif all(outcome == "UNMET" for _sub, outcome in sub_outcomes) and sub_outcomes:
                unmet_rules.append(
                    {
                        "rule_id": rule_id,
                        "field": field,
                        "label": label,
                        "source": source,
                        "mandatory": mandatory,
                        "outcome": "UNMET",
                        "explanation": f"None of the alternative criteria were met: {label}.",
                    }
                )
                if mandatory:
                    has_mandatory_failure = True
                else:
                    has_optional_gap = True
            else:
                missing_fields = [
                    str(sub.get("field", "")) for sub, out in sub_outcomes if out == "MISSING_INPUT"
                ]
                for mf in missing_fields:
                    if mf and mf not in missing_inputs:
                        missing_inputs.append(mf)
                unmet_rules.append(
                    {
                        "rule_id": rule_id,
                        "field": field,
                        "label": label,
                        "source": source,
                        "mandatory": mandatory,
                        "outcome": "MISSING_INPUT",
                        "explanation": (
                            f"Need one of ({', '.join(missing_fields)}) to evaluate: {label}."
                        ),
                    }
                )
                if mandatory:
                    has_mandatory_missing = True
                else:
                    has_optional_gap = True
            continue

        actual = normalized_inputs.get(field)
        outcome = _evaluate_atomic_predicate(operator, rule.get("value"), actual)
        if outcome == "MATCHED":
            matched_rules.append(
                {
                    "rule_id": rule_id,
                    "field": field,
                    "label": label,
                    "source": source,
                    "mandatory": mandatory,
                    "outcome": "MATCHED",
                    "explanation": f"Condition met ({field}={actual}).",
                }
            )
        elif outcome == "UNMET":
            unmet_rules.append(
                {
                    "rule_id": rule_id,
                    "field": field,
                    "label": label,
                    "source": source,
                    "mandatory": mandatory,
                    "outcome": "UNMET",
                    "explanation": f"Condition not met ({field}={actual}; requires {label}).",
                }
            )
            if mandatory:
                has_mandatory_failure = True
            else:
                has_optional_gap = True
        else:
            if field and field not in missing_inputs:
                missing_inputs.append(field)
            unmet_rules.append(
                {
                    "rule_id": rule_id,
                    "field": field,
                    "label": label,
                    "source": source,
                    "mandatory": mandatory,
                    "outcome": "MISSING_INPUT",
                    "explanation": f"Missing required input '{field}' to verify: {label}.",
                }
            )
            if mandatory:
                has_mandatory_missing = True
            else:
                has_optional_gap = True

    missing_documents = [doc for doc in required_documents if doc not in available_docs]

    if has_mandatory_failure:
        result_status = "INELIGIBLE"
    elif contradictions or has_mandatory_missing:
        result_status = "INSUFFICIENT_INFO"
    elif missing_documents or has_optional_gap:
        result_status = "POTENTIALLY_ELIGIBLE"
    else:
        result_status = "ELIGIBLE"

    return EvaluatedSchemeOutput(
        result_status=result_status,
        input_snapshot=normalized_inputs,
        matched_rules=matched_rules,
        unmet_rules=unmet_rules,
        missing_inputs=missing_inputs,
        missing_documents=missing_documents,
        contradictions=contradictions,
        rule_sources=rule_sources,
    )
