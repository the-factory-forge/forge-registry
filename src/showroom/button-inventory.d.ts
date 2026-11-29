declare module "virtual:showroom-button-inventory" {
  const inventory: {
    file: string;
    buttons: { tag: string; label: string; line: number }[];
  }[];
  export default inventory;
}
