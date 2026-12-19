import type { TableSelectionLabels } from "@/components/utils/table-selection-labels";

export const frenchTableSelectionLabels = {
  selectRow: "Sélectionner la ligne",
  selectAllRows: "Sélectionner toutes les lignes",
  deleteSelected: "Supprimer la sélection",
  bulkDeleteTitle: "Supprimer les éléments sélectionnés ?",
  bulkDeleteDescription: "Cette action est irréversible.",
  bulkDeleteError:
    "Certains éléments n’ont pas pu être supprimés. Seuls ceux à réessayer restent affichés.",
  bulkPrepareError: "Impossible de préparer la suppression. Réessayez avant de confirmer.",
  bulkDeleted: "Éléments sélectionnés supprimés",
  bulkPending: "Veuillez patienter…",
  bulkCancel: "Annuler",
  bulkClose: "Fermer",
  bulkConfirm: "Supprimer",
  bulkRetry: "Réessayer",
} satisfies TableSelectionLabels;
