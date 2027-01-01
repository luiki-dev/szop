// Purpose: reads the category pictures a test's screen draws.
// Logic: takes each picture's name from its file's address.
// Exports: `icons`, for the tests of the screens with category icons.

// Every picture under an element, in order, as "fish" or, in greyscale,
// "fish grey".
export const icons = (element: Element | null | undefined) =>
  [...(element?.querySelectorAll("img") ?? [])].map((img) => {
    const name = /([a-z-]+)\.svg/.exec(img.getAttribute("src") ?? "")?.[1];
    return img.classList.contains("grayscale") ? `${name ?? "?"} grey` : name;
  });
