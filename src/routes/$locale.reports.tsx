import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import {
  applyReportChange,
  emptyReport,
  ReportWorkflow,
  type ReportWorkflowLabels,
} from "@/components/plugins/reports";
import { LivePreview } from "@/showroom/live-preview";
import { PreviewLanguageSwitcher } from "@/showroom/preview-language-switcher";
import { SectionedEditor } from "@/showroom/reports/sectioned-editor";
import { showroomHead } from "@/showroom/seo";
import { ShowroomPreview } from "@/showroom/showroom-preview";

const french: ReportWorkflowLabels = {
  title: "Rapports",
  draft: "Brouillon",
  versions: "Versions",
  approval: "Validation",
  text: "Texte du rapport",
  saveDraft: "Enregistrer le brouillon",
  createVersion: "Créer une version",
  approveVersion: "Valider la version",
  continue: "Continuer",
  loading: "Chargement",
  saving: "Enregistrement",
  retry: "Réessayer",
  writeError: "Impossible d’enregistrer cette modification. Réessayez.",
  unsaved: "Modifications non enregistrées",
  saved: "Enregistré",
  noDraft: "Brouillon vide",
  noVersions: "Aucune version pour l’instant.",
  noCurrent: "Créez une version du brouillon enregistré pour la relire.",
  approved: "Validée",
  awaitingVersion: "En attente d’une version",
  awaitingApproval: "À valider",
  version: (number: number) => `Version ${number}`,
  changedDraft: "Le brouillon enregistré a changé pendant votre saisie.",
  savedText: "Dernier texte enregistré",
  replaceDraft: "Remplacer le brouillon enregistré",
};

function ReportsPreview() {
  const locale = Route.useParams().locale === "fr" ? "fr" : "en";
  const [report, setReport] = useState(emptyReport);
  const labels = locale === "fr" ? french : { title: "Reports" };
  return (
    <ShowroomPreview controls={<PreviewLanguageSwitcher />}>
      <LivePreview title={labels.title} item="@forge/reports">
        <div className="p-4 sm:p-6" lang={locale}>
          <ReportWorkflow
            scopeKey="showroom-report"
            report={report}
            labels={labels}
            renderDraftEditor={(field) => <SectionedEditor field={field} locale={locale} />}
            canEdit
            canApprove
            onChange={async (change, expectedRevision) => {
              setReport(applyReportChange(report, change, expectedRevision));
            }}
          />
        </div>
      </LivePreview>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/$locale/reports")({
  head: ({ match }) =>
    showroomHead({
      title: "Reports plugin",
      description: "Draft a report, review its version history and approve a saved version.",
      path: match.pathname,
    }),
  component: ReportsPreview,
});
