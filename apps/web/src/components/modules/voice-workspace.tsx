"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Mic, MicOff, Send, ShieldCheck, Volume2 } from "lucide-react";
import type {
  SupportedLanguage,
  VoiceCapabilities,
  VoiceInterpretResult,
} from "@careos-saathi/shared-types";
import { ElderSwitcher } from "@/components/care/elder-switcher";
import { FloralFrame, NouveauButton, NouveauCard } from "@/components/nouveau";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspaceSession } from "@/hooks/use-workspace-session";
import { ApiClientError } from "@/lib/api-client";
import { useLanguage } from "@/lib/i18n/language-context";
import { voiceService } from "@/services/voice.service";

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const SPEECH_LOCALE_MAP: Record<SupportedLanguage, string> = {
  en: "en-IN",
  hi: "hi-IN",
  mr: "mr-IN",
};

const SAMPLE_PHRASES: readonly { lang: SupportedLanguage; label: string; text: string }[] = [
  { lang: "mr", label: "Marathi", text: "माझी औषधे कधी घ्यायची आहेत?" },
  { lang: "hi", label: "Hindi", text: "मेरी अगली डॉक्टर की अपॉइंटमेंट कब है?" },
  { lang: "en", label: "English schemes", text: "What government schemes am I eligible for?" },
  { lang: "en", label: "English reminder", text: "Remind me to take my medication." },
];

export function VoiceWorkspace() {
  const router = useRouter();
  const { loading, accessToken, elders } = useWorkspaceSession();
  const { language, setLanguage, t } = useLanguage();

  const [selectedElderId, setSelectedElderId] = useState("");
  const [capabilities, setCapabilities] = useState<VoiceCapabilities | null>(null);
  const [transcript, setTranscript] = useState("");
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [result, setResult] = useState<VoiceInterpretResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  useEffect(() => {
    const first = elders[0];
    if (!selectedElderId && first) {
      setSelectedElderId(first.id);
    }
  }, [elders, selectedElderId]);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    voiceService
      .getCapabilities(accessToken)
      .then((res) => setCapabilities(res.data))
      .catch(() => {});
  }, [accessToken]);

  function startListening() {
    setErrorMessage(null);
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      setErrorMessage(
        "Browser microphone speech recognition is unavailable here. Type or edit your command in the box below."
      );
      return;
    }
    try {
      const recognition = new Ctor();
      recognition.lang = SPEECH_LOCALE_MAP[language];
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event) => {
        const spoken = event.results?.[0]?.[0]?.transcript ?? "";
        if (spoken) setTranscript(spoken);
        setListening(false);
      };
      recognition.onerror = (event) => {
        setListening(false);
        setErrorMessage(
          event.error === "not-allowed"
            ? "Microphone permission was denied. You can type your request safely below."
            : `Voice input error (${event.error}). You can edit or type your request below.`
        );
      };
      recognition.onend = () => setListening(false);
      recognitionRef.current = recognition;
      setListening(true);
      recognition.start();
    } catch {
      setListening(false);
      setErrorMessage("Could not start microphone recognition. Use text input below.");
    }
  }

  function stopListening() {
    recognitionRef.current?.stop();
    setListening(false);
  }

  function speakText(text: string, lang: SupportedLanguage) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = SPEECH_LOCALE_MAP[lang];
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  }

  async function handleInterpret(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || !transcript.trim()) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      const res = await voiceService.interpret(
        {
          transcript: transcript.trim(),
          language,
          elderId: selectedElderId || null,
        },
        accessToken
      );
      setResult(res.data);
      speakText(res.data.spokenResponse, res.data.language);
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : "Unable to interpret command.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <p className="py-8 text-base text-[#495858]">{t.common.loadingWorkspace}</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#cfb53b]/60 bg-[#fffdd0] text-[#008080]">
            <Mic className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-3xl font-bold text-[#1c2526]">{t.modules.voiceTitle}</h1>
            <p className="text-base text-[#495858]">{t.modules.voiceSubtitle}</p>
          </div>
        </div>
        <ElderSwitcher
          elders={elders}
          selectedElderId={selectedElderId}
          onSelect={setSelectedElderId}
        />
      </div>

      {capabilities && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#008080]/30 bg-[#008080]/5 p-4 text-sm text-[#1c2526]">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#008080]" aria-hidden="true" />
          <span>{capabilities.privacyNotice}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-[#800020]/30 bg-[#800020]/5 p-4 text-base text-[#800020]"
        >
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <FloralFrame>
            <h2 className="mb-4 text-xl font-bold text-[#1c2526]">Speak or confirm transcript</h2>
            <form onSubmit={(e) => void handleInterpret(e)} className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-[#1c2526]">Voice language:</span>
                {(["mr", "hi", "en"] as const).map((langOption) => (
                  <Button
                    key={langOption}
                    type="button"
                    size="sm"
                    variant={language === langOption ? "default" : "outline"}
                    onClick={() => setLanguage(langOption)}
                  >
                    {langOption === "mr" ? "मराठी" : langOption === "hi" ? "हिन्दी" : "English"}
                  </Button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {!listening ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={startListening}
                    aria-label={t.modules.startListening}
                  >
                    <Mic className="h-4 w-4 text-[#008080]" aria-hidden="true" />
                    <span>{t.modules.startListening}</span>
                  </Button>
                ) : (
                  <Button type="button" variant="destructive" onClick={stopListening}>
                    <MicOff className="h-4 w-4" aria-hidden="true" />
                    <span>{t.modules.stopListening}</span>
                  </Button>
                )}
                <Badge variant={listening ? "warning" : "outline"}>
                  {listening
                    ? "Listening..."
                    : speechSupported
                      ? "Microphone ready"
                      : "Text fallback active"}
                </Badge>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="voice-transcript">Heard / typed transcript (editable)</Label>
                <Textarea
                  id="voice-transcript"
                  required
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  placeholder="Speak using the microphone or type your question in Marathi, Hindi, or English..."
                />
              </div>

              <NouveauButton type="submit" disabled={busy || !transcript.trim()}>
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{t.modules.interpretCommand}</span>
              </NouveauButton>
            </form>
          </FloralFrame>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <NouveauCard className="space-y-3 p-5">
            <h2 className="text-lg font-bold text-[#1c2526]">Quick example phrases</h2>
            <div className="space-y-2">
              {SAMPLE_PHRASES.map((phrase) => (
                <button
                  key={phrase.text}
                  type="button"
                  onClick={() => {
                    setLanguage(phrase.lang);
                    setTranscript(phrase.text);
                  }}
                  className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[#d6ceb0] bg-[#fffff9] px-3.5 py-2 text-left text-sm hover:border-[#008080]"
                >
                  <span>{phrase.text}</span>
                  <Badge variant="outline">{phrase.label}</Badge>
                </button>
              ))}
            </div>
          </NouveauCard>

          {result && (
            <NouveauCard className="space-y-4 p-5">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="success">{result.intent}</Badge>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => speakText(result.spokenResponse, result.language)}
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  <span>{t.modules.speakReply}</span>
                </Button>
              </div>
              <p className="text-base font-medium text-[#1c2526]">{result.spokenResponse}</p>

              {result.requiresConfirmation && result.confirmationPrompt && (
                <div className="rounded-xl border border-[#cfb53b] bg-[#fffdd0] p-4 text-sm text-[#1c2526]">
                  <p className="font-bold">Confirmation required</p>
                  <p className="mt-1">{result.confirmationPrompt}</p>
                </div>
              )}

              {result.targetRoute && (
                <NouveauButton onClick={() => router.push(result.targetRoute!)}>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Open {result.targetRoute}</span>
                </NouveauButton>
              )}
            </NouveauCard>
          )}
        </div>
      </div>
    </div>
  );
}
