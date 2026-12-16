interface SiteConfig {
  name: string;
  /** Link for the single "contact" button (WhatsApp or mailto). Empty hides the button. */
  contactUrl: string;
  /** Public repository, shown on the "about the prices" screen once the code is uploaded. */
  repoUrl: string;
  /** Where the browser keeps the cart on this device. */
  cartStorageKey: string;
}

/** Site-wide settings that are not prices. Edit here, not inside the screens. */
export const SITE: SiteConfig = {
  name: "קופה שקופה",
  contactUrl: "",
  repoUrl: "https://github.com/HaZorea90/kupa_shkufa",
  cartStorageKey: "kupa.cart.v1",
};
