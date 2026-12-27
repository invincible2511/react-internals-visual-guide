# Contributing

Thanks for helping. Corrections matter more than additions here: a guide about how React works is only useful if it is right.

## Reporting a mistake

Open an issue with:

- the chapter and the sentence or diagram that is wrong,
- what you believe is correct,
- a source: a react.dev page, a React blog post or RFC, or a link to the React source at a specific version.

## Changing a chapter

Chapters live in `docs/chapters/` and are the single source for both GitHub and the website.

- **Back every non-trivial claim.** Public behaviour links to react.dev or the React blog. Internals (fiber fields, lanes, function names in the source) are labelled as implementation details and name the React version you checked.
- **If you are not sure, leave it out** or say plainly that it is uncertain.
- **Write it yourself.** Do not copy or closely paraphrase other guides, courses or blog posts. Short quotes from react.dev with a link are fine.
- **Keep the structure:** front matter (`title`, `description` under 160 characters), an "In one minute" box right after the H1 (`> [!TIP]`, then `> **In one minute**`, then 3 or 4 plain-language bullets with the core idea and why it matters), explanation, at least one Mermaid diagram, "Run it", "Common misconceptions", "Check yourself" (3 to 5 questions in `<details markdown="1">` blocks), "References".
- **Plain tone.** Sentence case headings, no emoji, no hype.
- Link to examples with absolute GitHub URLs (`https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/...`), because `examples/` is outside the site's docs folder.

- Notes use GitHub alerts (`> [!NOTE]`), which render on GitHub and as notes on the site.

A new chapter needs no site configuration: the sidebar, numbering, social image and structured data come from the file name and front matter.

Check the site builds:

```bash
cd website && npm ci && npm run build
```

## Changing an example

Examples live in `examples/NN-slug/` and share one npm workspace.

- Keep them minimal: React, React DOM and Vite only. No UI libraries.
- Show the behaviour the chapter describes, with console logs or on-screen output a reader can check.
- Code that reads React internals must say so in a comment at the top and name the React version it was tested against.

```bash
cd examples
npm install
npm run dev -w NN-slug
npm run build
```

## Licensing of contributions

By contributing you agree that text and diagrams are licensed under CC BY 4.0 (`LICENSE-DOCS`) and code under MIT (`LICENSE-CODE`).
