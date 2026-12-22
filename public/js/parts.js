// A part is a screen written as an HTML file.
//
//   parts/add-feed.html   is mounted by   <add-feed-screen></add-feed-screen>
//
// The name of a custom element must contain a dash, so the tag is the name of the file with
// `-screen` after it.
//
// The custom element only puts the markup of the file into itself. It does not use a shadow
// DOM, so kiosque.css applies to the markup and Alpine initialises it.
export const defineParts = (names) =>
  Promise.all(
    names.map(async (name) => {
      const markup = await fetch(`parts/${name}.html`).then((response) => response.text());

      customElements.define(
        `${name}-screen`,
        class extends HTMLElement {
          // A tag that moves in the page connects again. The markup goes in once.
          connectedCallback() {
            if (!this.children.length) this.innerHTML = markup;
          }
        },
      );
    }),
  );
