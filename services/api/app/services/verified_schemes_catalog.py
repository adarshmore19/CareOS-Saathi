"""Verified Maharashtra and Central Government elderly welfare schemes catalog."""

from datetime import UTC, datetime
from typing import Any

VERIFIED_AT = datetime(2026, 12, 18, 0, 0, tzinfo=UTC)

VERIFIED_SCHEMES_CATALOG: tuple[dict[str, Any], ...] = (
    {
        "slug": "maharashtra-shravanbal-seva-pension",
        "title": "Shravanbal Seva Rajya Nivruttivetan Yojana (Maharashtra)",
        "title_hi": "श्रवणबाल सेवा राज्य निवृत्तिवेतन योजना (महाराष्ट्र)",
        "title_mr": "श्रावणबाळ सेवा राज्य निवृत्तीवेतन योजना (महाराष्ट्र)",
        "authority": (
            "Social Justice and Special Assistance Department, Government of Maharashtra"
        ),
        "authority_level": "STATE",
        "state_code": "MH",
        "category": "PENSION",
        "description": (
            "State monthly pension scheme for destitute senior citizens domiciled in "
            "Maharashtra. Standard monthly assistance is Rs. 1,500 per month via Direct "
            "Benefit Transfer."
        ),
        "benefits_summary": (
            "Rs. 1,500 per month DBT pension for eligible senior citizens aged 65+ "
            "(higher notified rates apply for eligible Divyang categories under state revisions)."
        ),
        "application_process": (
            "Submit an application with Aadhaar, age proof, Maharashtra domicile/residency "
            "proof, income certificate or BPL proof, and Aadhaar-linked bank passbook through "
            "the local Tehsildar / Talathi / District Social Welfare office or Aaple Sarkar Kendra."
        ),
        "official_source_url": "https://sjsa.maharashtra.gov.in/",
        "required_document_categories": [
            "AADHAAR",
            "INCOME_CERTIFICATE",
            "BANK_DOCUMENT",
        ],
        "eligibility_rules": [
            {
                "rule_id": "sb-state-mh",
                "field": "state_code",
                "operator": "eq",
                "value": "MH",
                "mandatory": True,
                "label": "Permanent resident / domicile of Maharashtra (MH)",
                "source": "SJSA Maharashtra — Shravanbal Seva Rajya Nivruttivetan Yojana",
            },
            {
                "rule_id": "sb-age-65",
                "field": "age",
                "operator": "gte",
                "value": 65,
                "mandatory": True,
                "label": "Applicant must be aged 65 years or older",
                "source": "SJSA Maharashtra — Shravanbal Seva Rajya Nivruttivetan Yojana",
            },
            {
                "rule_id": "sb-economic-limit",
                "field": "economic_criteria",
                "operator": "or_group",
                "mandatory": True,
                "label": (
                    "Below Poverty Line (BPL) household OR annual family income up to Rs. 21,000"
                ),
                "source": "SJSA Maharashtra — Shravanbal Seva Rajya Nivruttivetan Yojana",
                "sub_rules": [
                    {
                        "rule_id": "sb-bpl",
                        "field": "bpl_status",
                        "operator": "boolean_true",
                        "value": True,
                        "label": "Listed on Below Poverty Line (BPL) roster",
                        "source": "SJSA Maharashtra",
                    },
                    {
                        "rule_id": "sb-income",
                        "field": "annual_income_inr",
                        "operator": "lte",
                        "value": 21000,
                        "label": (
                            "Annual family income does not exceed Rs. 21,000 "
                            "(Rs. 50,000 if certified disability)"
                        ),
                        "source": "SJSA Maharashtra",
                    },
                ],
            },
            {
                "rule_id": "sb-no-other-pension",
                "field": "has_other_pension",
                "operator": "boolean_false",
                "value": False,
                "mandatory": False,
                "label": "Not receiving another overlapping regular government pension",
                "source": "SJSA Maharashtra",
            },
        ],
        "rule_version": "2026.1",
        "is_verified": True,
        "source_type": "VERIFIED_OFFICIAL",
        "last_verified_at": VERIFIED_AT,
        "is_active": True,
    },
    {
        "slug": "nsap-ignoaps-old-age-pension",
        "title": "Indira Gandhi National Old Age Pension Scheme (IGNOAPS)",
        "title_hi": "इंदिरा गांधी राष्ट्रीय वृद्धावस्था पेंशन योजना (IGNOAPS)",
        "title_mr": "इंदिरा गांधी राष्ट्रीय वृद्धापकाळ निवृत्तीवेतन योजना (IGNOAPS)",
        "authority": "Ministry of Rural Development, Government of India (NSAP)",
        "authority_level": "CENTRAL",
        "state_code": "ALL",
        "category": "PENSION",
        "description": (
            "Central social assistance pension for senior citizens belonging to Below Poverty "
            "Line (BPL) households across India."
        ),
        "benefits_summary": (
            "Central share of Rs. 200/month for ages 60–79 and Rs. 500/month for ages 80+, "
            "plus applicable state government top-ups via DBT."
        ),
        "application_process": (
            "Apply offline at your Gram Panchayat / Block Development Office (rural) or Municipal "
            "Office / Social Welfare Department (urban), or track via nsap.nic.in and UMANG."
        ),
        "official_source_url": "https://nsap.nic.in/",
        "required_document_categories": [
            "AADHAAR",
            "INCOME_CERTIFICATE",
            "BANK_DOCUMENT",
        ],
        "eligibility_rules": [
            {
                "rule_id": "ignoaps-age-60",
                "field": "age",
                "operator": "gte",
                "value": 60,
                "mandatory": True,
                "label": "Applicant must be 60 years of age or older",
                "source": "NSAP Ministry of Rural Development Guidelines",
            },
            {
                "rule_id": "ignoaps-bpl",
                "field": "bpl_status",
                "operator": "boolean_true",
                "value": True,
                "mandatory": True,
                "label": "Household must belong to the Below Poverty Line (BPL) category",
                "source": "NSAP Ministry of Rural Development Guidelines",
            },
            {
                "rule_id": "ignoaps-no-central-pension",
                "field": "has_other_pension",
                "operator": "boolean_false",
                "value": False,
                "mandatory": False,
                "label": "Should not be receiving another regular Central Government pension",
                "source": "NSAP Guidelines",
            },
        ],
        "rule_version": "2026.1",
        "is_verified": True,
        "source_type": "VERIFIED_OFFICIAL",
        "last_verified_at": VERIFIED_AT,
        "is_active": True,
    },
    {
        "slug": "ab-pmjay-vay-vandana-70-plus",
        "title": "Ayushman Vay Vandana Card — AB PM-JAY (Senior Citizens 70+)",
        "title_hi": "आयुष्मान वय वंदना कार्ड — एबी पीएम-जेएवाई (70+ वरिष्ठ नागरिक)",
        "title_mr": "आयुष्मान वय वंदना कार्ड — एबी पीएम-जेएवाई (७०+ ज्येष्ठ नागरिक)",
        "authority": "National Health Authority (NHA), Ministry of Health & Family Welfare",
        "authority_level": "CENTRAL",
        "state_code": "ALL",
        "category": "HEALTHCARE",
        "description": (
            "Universal health coverage expansion under Ayushman Bharat PM-JAY providing free "
            "health insurance cover for all senior citizens aged 70+ irrespective of income."
        ),
        "benefits_summary": (
            "Up to Rs. 5 lakh per year cashless secondary and tertiary hospitalization coverage "
            "across empanelled hospitals (additional top-up if family already holds PM-JAY)."
        ),
        "application_process": (
            "Complete Aadhaar-based e-KYC on beneficiary.nha.gov.in, the Ayushman mobile app, "
            "or visit your nearest Common Service Centre (CSC) or empanelled hospital."
        ),
        "official_source_url": "https://beneficiary.nha.gov.in/",
        "required_document_categories": ["AADHAAR"],
        "eligibility_rules": [
            {
                "rule_id": "vv-age-70",
                "field": "age",
                "operator": "gte",
                "value": 70,
                "mandatory": True,
                "label": (
                    "Senior citizen aged 70 years or older per Aadhaar date of birth "
                    "(no income cap)"
                ),
                "source": "National Health Authority — AB PM-JAY Vay Vandana Expansion",
            },
        ],
        "rule_version": "2026.1",
        "is_verified": True,
        "source_type": "VERIFIED_OFFICIAL",
        "last_verified_at": VERIFIED_AT,
        "is_active": True,
    },
    {
        "slug": "maharashtra-mjpjay-health-assurance",
        "title": "Mahatma Jyotirao Phule Jan Arogya Yojana (MJPJAY)",
        "title_hi": "महात्मा ज्योतिराव फुले जन आरोग्य योजना (MJPJAY)",
        "title_mr": "महात्मा ज्योतिराव फुले जन आरोग्य योजना (MJPJAY)",
        "authority": "State Health Assurance Society (SHAS), Government of Maharashtra",
        "authority_level": "STATE",
        "state_code": "MH",
        "category": "HEALTHCARE",
        "description": (
            "Flagship Maharashtra state cashless hospitalization and specialized surgical "
            "assurance program integrated with AB PM-JAY across empanelled hospitals."
        ),
        "benefits_summary": (
            "Cashless coverage up to Rs. 5 lakh per family per year for covered medical, "
            "surgical, and critical care procedures at network hospitals."
        ),
        "application_process": (
            "Visit any MJPJAY empanelled hospital with Aadhaar and Ration Card (or PM-JAY card) "
            "and consult the hospital's Arogyamitra desk for verification and pre-authorisation."
        ),
        "official_source_url": "https://www.jeevandayee.gov.in/",
        "required_document_categories": ["AADHAAR", "OTHER_GOVERNMENT_DOCUMENT"],
        "eligibility_rules": [
            {
                "rule_id": "mjpjay-state-mh",
                "field": "state_code",
                "operator": "eq",
                "value": "MH",
                "mandatory": True,
                "label": ("Resident family in the State of Maharashtra with valid Ration/ID card"),
                "source": "State Health Assurance Society Maharashtra (jeevandayee.gov.in)",
            },
        ],
        "rule_version": "2026.1",
        "is_verified": True,
        "source_type": "VERIFIED_OFFICIAL",
        "last_verified_at": VERIFIED_AT,
        "is_active": True,
    },
    {
        "slug": "central-rashtriya-vayoshri-yojana",
        "title": "Rashtriya Vayoshri Yojana (RVY)",
        "title_hi": "राष्ट्रीय वयोश्री योजना (RVY)",
        "title_mr": "राष्ट्रीय वयोश्री योजना (RVY)",
        "authority": "Ministry of Social Justice and Empowerment (Implemented by ALIMCO)",
        "authority_level": "CENTRAL",
        "state_code": "ALL",
        "category": "SENIOR_CITIZEN_WELFARE",
        "description": (
            "Provides free physical aids and assisted-living devices (walking sticks, hearing "
            "aids, spectacles, wheelchairs, walkers) to senior citizens with age-related "
            "infirmities."
        ),
        "benefits_summary": (
            "Free assisted-living devices assessed at district ALIMCO camps; doorstep delivery "
            "provisions exist for beneficiaries aged 80+."
        ),
        "application_process": (
            "Attend district-level ALIMCO assessment camps or contact your District Social "
            "Welfare Office with Aadhaar, age proof, and BPL or monthly income <= Rs. 15,000."
        ),
        "official_source_url": "https://socialjustice.gov.in/",
        "required_document_categories": [
            "AADHAAR",
            "INCOME_CERTIFICATE",
            "DISABILITY_CERTIFICATE",
        ],
        "eligibility_rules": [
            {
                "rule_id": "rvy-age-60",
                "field": "age",
                "operator": "gte",
                "value": 60,
                "mandatory": True,
                "label": "Senior citizen aged 60 years or older",
                "source": "Ministry of Social Justice & Empowerment — RVY Guidelines",
            },
            {
                "rule_id": "rvy-economic",
                "field": "economic_criteria",
                "operator": "or_group",
                "mandatory": True,
                "label": (
                    "BPL category OR monthly family income <= Rs. 15,000 (annual <= Rs. 1,80,000)"
                ),
                "source": "Ministry of Social Justice & Empowerment — RVY Guidelines",
                "sub_rules": [
                    {
                        "rule_id": "rvy-bpl",
                        "field": "bpl_status",
                        "operator": "boolean_true",
                        "value": True,
                        "label": "Belongs to Below Poverty Line (BPL) category",
                        "source": "MSJE RVY Guidelines",
                    },
                    {
                        "rule_id": "rvy-income",
                        "field": "annual_income_inr",
                        "operator": "lte",
                        "value": 180000,
                        "label": (
                            "Annual family income does not exceed Rs. 1,80,000 (Rs. 15,000/month)"
                        ),
                        "source": "MSJE RVY Guidelines",
                    },
                ],
            },
            {
                "rule_id": "rvy-infirmity",
                "field": "disability_percent",
                "operator": "gte",
                "value": 1,
                "mandatory": False,
                "label": (
                    "Suffering from age-related infirmity/impairment verified at assessment camp"
                ),
                "source": "MSJE RVY Guidelines",
            },
        ],
        "rule_version": "2026.1",
        "is_verified": True,
        "source_type": "VERIFIED_OFFICIAL",
        "last_verified_at": VERIFIED_AT,
        "is_active": True,
    },
    {
        "slug": "nsap-igndps-disability-pension",
        "title": "Indira Gandhi National Disability Pension Scheme (IGNDPS)",
        "title_hi": "इंदिरा गांधी राष्ट्रीय दिव्यांग पेंशन योजना (IGNDPS)",
        "title_mr": "इंदिरा गांधी राष्ट्रीय दिव्यांग निवृत्तीवेतन योजना (IGNDPS)",
        "authority": "Ministry of Rural Development, Government of India (NSAP)",
        "authority_level": "CENTRAL",
        "state_code": "ALL",
        "category": "DISABILITY_SUPPORT",
        "description": (
            "Central pension assistance for adults and seniors in BPL households living with "
            "severe or multiple disabilities (80% or above)."
        ),
        "benefits_summary": (
            "Central assistance of Rs. 300/month (ages 18–79) and Rs. 500/month (80+), plus "
            "applicable state government top-ups."
        ),
        "application_process": (
            "Apply via local Gram Panchayat / Municipal Office / District Social Welfare "
            "Officer or track via nsap.nic.in / UMANG with UDID / medical certificate (>= 80%)."
        ),
        "official_source_url": "https://nsap.nic.in/",
        "required_document_categories": [
            "AADHAAR",
            "DISABILITY_CERTIFICATE",
            "INCOME_CERTIFICATE",
            "BANK_DOCUMENT",
        ],
        "eligibility_rules": [
            {
                "rule_id": "igndps-age-18",
                "field": "age",
                "operator": "gte",
                "value": 18,
                "mandatory": True,
                "label": "Applicant must be 18 years of age or older",
                "source": "NSAP IGNDPS Guidelines",
            },
            {
                "rule_id": "igndps-disability-80",
                "field": "disability_percent",
                "operator": "gte",
                "value": 80,
                "mandatory": True,
                "label": "Certified severe or multiple disability of 80% or higher",
                "source": "NSAP IGNDPS Guidelines",
            },
            {
                "rule_id": "igndps-bpl",
                "field": "bpl_status",
                "operator": "boolean_true",
                "value": True,
                "mandatory": True,
                "label": "Household listed in Below Poverty Line (BPL) category",
                "source": "NSAP IGNDPS Guidelines",
            },
        ],
        "rule_version": "2026.1",
        "is_verified": True,
        "source_type": "VERIFIED_OFFICIAL",
        "last_verified_at": VERIFIED_AT,
        "is_active": True,
    },
    {
        "slug": "maharashtra-sanjay-gandhi-niradhar",
        "title": "Sanjay Gandhi Niradhar Anudan Yojana (Maharashtra)",
        "title_hi": "संजय गांधी निराधार अनुदान योजना (महाराष्ट्र)",
        "title_mr": "संजय गांधी निराधार अनुदान योजना (महाराष्ट्र)",
        "authority": (
            "Social Justice and Special Assistance Department, Government of Maharashtra"
        ),
        "authority_level": "STATE",
        "state_code": "MH",
        "category": "FINANCIAL_ASSISTANCE",
        "description": (
            "Monthly financial assistance for destitute persons, widows, persons with "
            "disabilities, and critically ill residents aged 18–65 in Maharashtra."
        ),
        "benefits_summary": (
            "Rs. 1,500/month DBT financial assistance for general eligible beneficiaries "
            "(Rs. 2,500/month for eligible Divyang beneficiaries)."
        ),
        "application_process": (
            "Apply at your Tehsildar / District Collector / Setu Kendra or online via "
            "aaplesarkar.mahaonline.gov.in."
        ),
        "official_source_url": "https://aaplesarkar.mahaonline.gov.in/",
        "required_document_categories": [
            "AADHAAR",
            "INCOME_CERTIFICATE",
            "BANK_DOCUMENT",
        ],
        "eligibility_rules": [
            {
                "rule_id": "sgn-state-mh",
                "field": "state_code",
                "operator": "eq",
                "value": "MH",
                "mandatory": True,
                "label": "Permanent resident / domicile of Maharashtra (MH)",
                "source": "SJSA Maharashtra — Sanjay Gandhi Niradhar Anudan Yojana",
            },
            {
                "rule_id": "sgn-age-min",
                "field": "age",
                "operator": "gte",
                "value": 18,
                "mandatory": True,
                "label": "Applicant must be at least 18 years old",
                "source": "SJSA Maharashtra",
            },
            {
                "rule_id": "sgn-age-max",
                "field": "age",
                "operator": "lte",
                "value": 64,
                "mandatory": True,
                "label": (
                    "Applicant must be under 65 years "
                    "(65+ applicants transition to Shravanbal Seva)"
                ),
                "source": "SJSA Maharashtra",
            },
            {
                "rule_id": "sgn-economic",
                "field": "economic_criteria",
                "operator": "or_group",
                "mandatory": True,
                "label": (
                    "BPL family OR annual income <= Rs. 21,000 (Rs. 50,000 if certified disability)"
                ),
                "source": "SJSA Maharashtra",
                "sub_rules": [
                    {
                        "rule_id": "sgn-bpl",
                        "field": "bpl_status",
                        "operator": "boolean_true",
                        "value": True,
                        "label": "Listed on Below Poverty Line (BPL) roster",
                        "source": "SJSA Maharashtra",
                    },
                    {
                        "rule_id": "sgn-income",
                        "field": "annual_income_inr",
                        "operator": "lte",
                        "value": 21000,
                        "label": "Annual family income does not exceed Rs. 21,000",
                        "source": "SJSA Maharashtra",
                    },
                ],
            },
        ],
        "rule_version": "2026.1",
        "is_verified": True,
        "source_type": "VERIFIED_OFFICIAL",
        "last_verified_at": VERIFIED_AT,
        "is_active": True,
    },
)
