import { useEffect, useRef, useState } from "react";

// Minimal typing of the vendor-prefixed Web Speech API (Chrome-only).
interface SpeechRecognitionResultLike {
  0: { transcript: string };
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultLike[];
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: (event: SpeechRecognitionEventLike) => void;
  onerror: (event: SpeechRecognitionErrorEventLike) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

const getSpeechRecognitionAPI = (): SpeechRecognitionConstructor | undefined => {
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

// Heard words (accents already stripped) → French note names, including the
// everyday words that sound the same as a note.
const SPOKEN_NOTES = new Map([
  ["do", "Do"],
  ["doh", "Do"],
  ["dos", "Do"],
  ["re", "Ré"],
  ["mi", "Mi"],
  ["mie", "Mi"],
  ["mis", "Mi"],
  ["mit", "Mi"],
  ["fa", "Fa"],
  ["sol", "Sol"],
  ["sole", "Sol"],
  ["sols", "Sol"],
  ["la", "La"],
  ["las", "La"],
  ["si", "Si"],
]);

// The first note named wins, but "la" only counts when it is the only one: it
// is also an article ("la note est si") and an adverb ("sol là").
export const findSpokenNote = (transcript: string): string | undefined => {
  const notes = transcript
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z]+/)
    // A note said twice can come back as one word: "dodo", "mimi".
    .map((word) => SPOKEN_NOTES.get(word.replace(/^(.+)\1$/, "$1")))
    .filter((note) => note !== undefined);
  return notes.find((note) => note !== "La") ?? notes[0];
};

export interface NoteSpeechRecognition {
  supported: boolean;
  listening: boolean;
  transcript: string;
  error: string;
  toggle: () => void;
}

// French voice dictation of note names. Calls `onNote` with the recognized
// note ("Do".."Si"); always invokes the latest callback (kept in a ref).
export const useNoteSpeechRecognition = (
  onNote: (note: string) => void,
): NoteSpeechRecognition => {
  const [supported, setSupported] = useState(true);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState("");

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const listeningRef = useRef(false);
  const errorRef = useRef("");
  const onNoteRef = useRef(onNote);

  useEffect(() => {
    onNoteRef.current = onNote;
  }, [onNote]);

  useEffect(() => {
    const SpeechRecognitionAPI = getSpeechRecognitionAPI();
    if (!SpeechRecognitionAPI) {
      setSupported(false);
      return;
    }

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = "fr-FR";
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      const result = event.results[event.resultIndex];
      const heard = result[0].transcript.toLowerCase().trim();
      setTranscript(heard);

      if (result.isFinal) {
        const foundNote = findSpokenNote(heard);
        if (foundNote) {
          onNoteRef.current(foundNote);
          setTranscript("");
        }
      }
    };

    recognition.onerror = (event) => {
      // Just a pause: onend fires next and restarts the recognition.
      if (event.error === "no-speech") return;
      console.error("Erreur reconnaissance vocale:", event.error);
      const message =
        event.error === "network"
          ? "Erreur réseau : Vérifiez votre connexion internet"
          : event.error === "not-allowed"
            ? "Accès au microphone refusé"
            : `Erreur : ${event.error}`;
      setError(message);
      errorRef.current = message;
      setListening(false);
      listeningRef.current = false;
    };

    recognition.onend = () => {
      // The API stops by itself after silence; restart unless the user
      // stopped intentionally or an error occurred.
      if (listeningRef.current && !errorRef.current) {
        try {
          recognition.start();
        } catch (e) {
          console.error("Impossible de redémarrer la reconnaissance:", e);
          setListening(false);
          listeningRef.current = false;
        }
      }
    };

    recognitionRef.current = recognition;

    return () => {
      listeningRef.current = false;
      recognition.stop();
    };
  }, []);

  const toggle = () => {
    const recognition = recognitionRef.current;
    if (!recognition) return;

    if (listeningRef.current) {
      listeningRef.current = false;
      recognition.stop();
      setListening(false);
      setTranscript("");
    } else {
      setError("");
      errorRef.current = "";
      listeningRef.current = true;
      setListening(true);
      try {
        recognition.start();
      } catch (e) {
        // Still stopping: onend starts it again.
        if (e instanceof DOMException && e.name === "InvalidStateError") return;
        listeningRef.current = false;
        setListening(false);
        console.error("Erreur au démarrage de la reconnaissance:", e);
        setError("Impossible de démarrer la reconnaissance vocale");
      }
    }
  };

  return { supported, listening, transcript, error, toggle };
};
