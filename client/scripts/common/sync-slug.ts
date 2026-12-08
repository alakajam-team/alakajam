import slug from "../../../shared/slug";

export default function syncSlug(inputSelector: string): void {
  $(inputSelector)
    .on("change", (event) => {
      const $titleInput = $(event.target);
      const slugText = slug($titleInput.val().toString());
      const $slugInput = $($titleInput.attr("data-sync-slug-input-selector"));
      if (!$slugInput.val()) {
        $slugInput.val(slugText);
      }
    });
}
