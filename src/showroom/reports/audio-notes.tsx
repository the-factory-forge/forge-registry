import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/buttons";
import { AudioNote, audioNoteLabels } from "@/components/connectors/projects-drive/audio-note";
import { ErrorBadge, StatusCount } from "@/components/status";

const english = {
  ...audioNoteLabels,
  audio: "Record audio",
  save: "Add note",
  cancel: "Cancel",
  nameHint: "Enter a name without slashes.",
  title: "Audio notes",
  local: "Audio notes stay in this preview until you leave.",
  choose: "Choose audio file",
  invalid: "Choose a nonempty audio file.",
};

const french: typeof english = {
  audio: "Enregistrer une note",
  duration: "Durée maximale d’une minute.",
  requesting: "En attente d’accès au microphone…",
  recording: "Enregistrement…",
  stop: "Arrêter",
  listen: "Écouter la note audio",
  name: "Nom de la note audio",
  unsupported: "Ce navigateur ne permet pas d’enregistrer. Vous pouvez choisir un fichier audio.",
  microphoneError: "Vérifiez l’accès au microphone, puis réessayez.",
  save: "Ajouter la note",
  cancel: "Annuler",
  nameHint: "Saisissez un nom sans barre oblique.",
  title: "Notes audio",
  local: "Les notes audio sont conservées jusqu’à la fermeture de cet aperçu.",
  choose: "Choisir un fichier audio",
  invalid: "Choisissez un fichier audio non vide.",
};

export function ReportAudioNotes({
  locale,
  readOnly = false,
  disabled = false,
}: {
  locale: string;
  readOnly?: boolean;
  disabled?: boolean;
}) {
  const labels = locale === "fr" ? french : english;
  const disclosure = useRef<HTMLDetailsElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [recorderVisible, setRecorderVisible] = useState(false);
  const urls = useRef<string[]>([]);
  const [notes, setNotes] = useState<{ name: string; url: string }[]>([]);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    const owned = urls.current;
    return () => {
      for (const url of owned) URL.revokeObjectURL(url);
    };
  }, []);

  useEffect(() => {
    const enclosing: HTMLDetailsElement[] = [];
    for (
      let node = disclosure.current;
      node;
      node = node.parentElement?.closest("details") ?? null
    ) {
      enclosing.push(node);
    }
    // Native disclosures keep the recorder mounted when an enclosing step closes.
    const update = () => setRecorderVisible(enclosing.every((node) => node.open));
    update();
    enclosing.forEach((node) => node.addEventListener("toggle", update));
    return () => enclosing.forEach((node) => node.removeEventListener("toggle", update));
  }, []);

  function addNote(file: File) {
    if (readOnly || disabled) return;
    const isAudio =
      file.type.startsWith("audio/") ||
      (!file.type && /\.(aac|flac|m4a|mp3|oga|ogg|opus|wav|webm)$/i.test(file.name));
    setInvalid(!file.size || !isAudio);
    if (!file.size || !isAudio) return;
    const url = URL.createObjectURL(file);
    urls.current.push(url);
    setNotes((saved) => [...saved, { name: file.name, url }]);
  }

  return (
    <details ref={disclosure} className="min-w-0 rounded-lg border border-border">
      <summary className="cursor-pointer rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">
        {labels.title} <StatusCount count={notes.length} />
      </summary>
      <div className="min-w-0 space-y-3 px-3 pb-3">
        <p className="text-xs text-muted-foreground">{labels.local}</p>
        {!readOnly && (
          <fieldset disabled={disabled} className="min-w-0 space-y-3">
            {recorderVisible && <AudioNote labels={labels} onSave={addNote} />}
            <input
              ref={input}
              type="file"
              hidden
              accept="audio/*"
              aria-label={labels.choose}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) addNote(file);
              }}
            />
            <Button onClick={() => input.current?.click()}>{labels.choose}</Button>
            {invalid && <ErrorBadge>{labels.invalid}</ErrorBadge>}
          </fieldset>
        )}
        {notes.length > 0 && (
          <ul aria-label={labels.title} className="space-y-3">
            {notes.map(({ name, url }) => (
              <li key={url} className="min-w-0 space-y-1">
                <p className="text-sm wrap-anywhere">{name}</p>
                {/* Personal recordings are reviewed locally before leaving the report. */}
                {/* oxlint-disable-next-line jsx-a11y/media-has-caption */}
                <audio
                  controls
                  preload="metadata"
                  src={url}
                  aria-label={name}
                  className="w-full min-w-0"
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
