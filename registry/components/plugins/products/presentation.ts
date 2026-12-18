import type { ReactNode } from "react";

import { buttonStyles } from "@/components/buttons";
import { cn } from "@/components/utils/cn";
import type { SlugLinkLabels } from "@/components/utils/editor-form";

export const productsLabels = {
  products: "Products",
  catalog: "Product catalog",
  categories: "Categories",
  allCategories: "All categories",
  noCategories: "No categories yet.",
  newCategory: "New category",
  editCategory: "Edit category",
  deleteCategory: "Delete category",
  parentCategory: "Parent category",
  mainCategory: "Main category",
  categorySaved: "Category saved.",
  categoryDeleted: "Category deleted.",
  categoryInUse: "Remove this category from its products before moving it.",
  categoryNameTaken: "This name is already used under the same parent.",
  categoryConflict: "This category has changed. Reopen it to review the latest version.",
  categoryDeleteError:
    "Could not delete. Check that the category is empty and unused, then try again.",
  name: "Name",
  slug: "URL slug",
  slugError: "Use lowercase letters, numbers and single hyphens. A product ID cannot be a slug.",
  slugTaken: "This URL slug is already in use. Choose another.",
  language: "Product language",
  pinLanguage: (name: string) => `Pin ${name}`,
  unpinLanguage: (name: string) => `Unpin ${name}`,
  description: "Description",
  price: "Price",
  banner: "Banner image",
  thumbnail: "Thumbnail",
  gallery: "Product photos",
  photo: (number: number) => `Photo ${number}`,
  addPhoto: "Add photo",
  choosePhoto: "Photo",
  removePhoto: "Remove photo",
  imageUrl: "Image URL",
  imageAlt: "Image description",
  imageUrlError: "Enter a site path starting with / or an HTTPS image URL.",
  imageFileError: "Choose a JPEG, PNG or WebP image up to 10 MiB.",
  uploadError: "Could not upload this photo. Choose the file again to retry.",
  uploading: "Uploading photo…",
  previousPhoto: "Previous photo",
  nextPhoto: "Next photo",
  photoPosition: (current: number, total: number) => `${current} / ${total}`,
  characteristics: "Characteristics",
  label: "Label",
  value: "Value",
  addCharacteristic: "Add characteristic",
  removeCharacteristic: "Remove characteristic",
  filterByStatus: "Filter by status",
  allStatuses: "All statuses",
  status: "Status",
  publicationStatus: "Publication status",
  published: "Published",
  private: "Private",
  actions: "Actions",
  edit: "Edit",
  deleteProduct: "Delete product",
  deleteDescription: (name: string) => `Permanently delete “${name}”?`,
  cancel: "Cancel",
  confirmDelete: "Delete",
  deleting: "Deleting…",
  deleted: "Product deleted.",
  deleteError: "Could not delete. Try again.",
  add: "New",
  createAction: "Create",
  product: "Product",
  search: "Search products",
  clearSearch: "Clear product search",
  searchEmpty: "No matching products.",
  editProduct: "Edit product",
  publish: "Publish",
  unpublish: "Unpublish",
  save: "Save",
  saved: "Product saved.",
  publishedNotice: "Product published.",
  hiddenNotice: "Product unpublished.",
  back: "Back to products",
  close: "Close",
  empty: "No products yet.",
  catalogEmpty: "No published products yet.",
  loading: "Loading products…",
  retry: "Refresh products",
  refreshError: "Error",
  readError: "Products could not be loaded.",
  saveError: "Could not save. Your changes are still here. Try again.",
  conflict: "This product has changed. Reopen it to review the latest version.",
  visibilityError: "Could not change visibility. Try again.",
  required: "Enter a value.",
  priceError: "Enter a valid price of zero or more.",
};
export type ProductsLabels = Partial<typeof productsLabels> & { slugLink?: SlugLinkLabels };
export interface ProductListProps {
  locale?: string;
  currency: string;
  imageUrl?: (src: string) => string;
  labels?: ProductsLabels;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  pagination?: ReactNode;
  className?: string;
}
export const productPrimaryClass = cn(
  buttonStyles("primary"),
  "min-h-10 rounded-lg px-4 py-2 md:min-h-10",
);
