# Example authoring instructions

Read [the model guide](README.md) before editing this directory. These sources
generate the checked-in demo pages and a versioned catalog for Storybook.

- Keep all current examples, native fallbacks, labels, translations, and stable
  anchors. Keep translations last in the page index.
- Author live markup once. Select displayed code from that file; do not add
  separately maintained snippet copies.
- Format source first, then recalculate every affected `include` and `highlight`
  range using the complete authored file's 1-based line numbers. Check that the
  selected HTML is balanced and retains all required referenced elements.
- Omit `include` for whole files. For display, remove only the terminal empty
  line introduced by a final LF or CRLF; preserve other whitespace.
- Keep highlighting separate from inclusion. Component opening and closing tags,
  including multiline attributes, are automatic. Component-specific CSS,
  JavaScript, and registration sources default to whole-file emphasis. Reserve
  `highlight` for partial selections beyond automatic tags; do not repeat tag
  ranges or whole-file ranges. Keep syntax and human language separate.
- Keep static configuration in HTML or data files. Optional behavior must be
  root-scoped, use safe text output, and return cleanup. Document-global setup
  must not be hidden inside a per-example behavior hook.
- Preserve the current attributes and event contracts. Example metadata does
  not define component properties or a new localization API.
- Run `npm run examples:build` after source edits, then `npm run examples:check`.
  Never edit `catalog.json` or generated demo HTML, CSS, or behavior entry points
  directly. Include regenerated output with its source changes.
- Preserve the shared demo shell contract. Edit consumer-owned `page.html` for
  this component's page structure, not starter-owned shared assets.
- Document-context examples require authored frame labels, height, and
  registration. Keep their styles and behavior inside the generated child
  document. The workspace spike exercises this support; the maxlength examples
  remain inline.
