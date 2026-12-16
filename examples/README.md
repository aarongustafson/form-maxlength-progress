# Shared example authoring model

This directory supplies both static demo pages and a versioned catalog for
Storybook stories. Start with the [default example](default-counter/example.json),
then compare [authored output](authored-counter-progress/example.json) and
[event handling](notification-events/example.json) for examples with CSS and JavaScript.

**This is a connected maxlength pilot, not a library-wide migration.** The
[builder](../scripts/build-examples.js) generates the three existing
[demo pages](../demo/index.html), their component-specific CSS, a behavior entry
point, and [catalog.json](catalog.json). The package publishes the compiled
catalog and its referenced notification behavior module, not this authoring
tree. No release has been made.

The compiler and Pages builder come from the canonical starter. Follow its
[authoring and catalog contract](https://github.com/aarongustafson/web-component-starter/blob/main/examples/README.md)
for shared behavior; make shared builder fixes there rather than forking these
scripts.

From the component root:

```sh
npm run examples:build
npm run examples:check
```

Commit source changes and generated output together. The check is read-only,
fails on stale or missing output, and runs through lint and the Pages workflow.
The browser receives complete static HTML; no client-side JSON or template
loader is needed. The separate Storybook adapter consumes the compiled catalog,
not the demo page DOM. The existing hand-authored catalog stories remain intact
alongside the new component-owned examples.

### Build the public site

Run `npm run pages:build` to check the generated examples and stage the public
site in ignored `_site/`. Pages uploads that directory, not the checkout.
The build replaces previous staged output and includes the rendered README,
the three demo pages, their runtime and shared-shell assets, and the behavior
modules referenced by the compiled examples. It keeps their relative URLs.
Source-document links in the rendered README point to GitHub; demo links stay
local.

Development dependencies, tests, build scripts, authoring metadata, and the
Storybook catalog do not belong in the site artifact. The catalog remains part
of the npm package for the separate adapter. Declare public runtime files and
their local dependencies in `index.json`'s `publicFiles`, independently of npm
package `files` and exports. The builder checks the full public file plan before
replacing a previous stage. Do not copy dependency directories or authoring files
to make a missing dependency appear to work.

## What goes where

```text
examples/
  index.json                       Page composition and component identity
  page.html                        Component-owned static page template
  catalog.json                     Generated adapter input; do not hand-edit
  styles.css                       Common component-example presentation
  content/                         Page introduction, fallback, and group prose
  default-counter/
    example.json                   Identity, context, and source selections
    description.html               Explanation outside the live example
    example.html                   Complete live markup
  authored-counter-progress/
    example.json
    description.html
    example.html
    styles.css                     The CSS this example teaches
  notification-events/
    example.json
    description.html
    example.html
    behavior.js                    Root-scoped setup with teardown
  esm-manual-registration/
    example.json
    description.html
    example.html
    registration.html              Document-level module registration
  ...
```

Each example owns its markup, explanation, optional styles, and optional behavior.
JSON describes how to use those files; it does not contain HTML strings or
component API definitions.

Displayed source converts each indentation tab to two spaces before removing
common indentation. The catalog and copied snippets use the same compact
spacing; authored files, live markup, and tabs within code remain unchanged.

### Compose pages separately

[index.json](index.json) lists the three existing demo destinations and their
sections. An `example` entry creates one headed example. A group has its own
`id`, `title`, `description`, and ordered `examples`, preserving the nested
"Allow values beyond the limit" section.

The main page retains all eight examples and their anchors. The proposed order
moves French and Arabic to the end. Both CDN
pages retain their own example anchors and registration methods.

The index is deliberately not a replacement for the shared demo shell. The
page template retains its header, resource links, skip link, footer, authored
enhancement messages, and permanent Code-first tabs. It must not move live
children when toggling tabs. See the [demo editing guide](../demo/README.md).

### Describe an example

| Field           | Meaning                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------- |
| `id`            | Stable example anchor, independent of the title or directory name.                                |
| `title`         | Heading text, in the surrounding page's language.                                                 |
| `description`   | HTML prose shown before the code/live pair.                                                       |
| `lang`          | Human language of the live example and its displayed source.                                      |
| `dir`           | Reading direction of the live example.                                                            |
| `labels.code`   | Accessible name of the displayed code; use the syntax label to distinguish multiple source files. |
| `labels.live`   | Accessible name of the live example.                                                              |
| `live.html`     | Complete native fallback and component markup.                                                    |
| `live.styles`   | Optional stylesheets needed by the live example.                                                  |
| `live.behavior` | Optional module file and setup export; listing source code does not execute it.                   |
| `sources`       | Ordered source excerpts to display, with independent inclusion and highlighting.                  |
| `storybook`     | `false` excludes a demo-only example; omitted means eligible for a future adapter.                |

File references are relative to the JSON file containing them. The exception is
`pages[].output`, which names a destination relative to the repository root.
Registration fragments and prose retain URLs relative to their intended demo
destination. The Storybook adapter rebases documentation links rather
than treating them as links within Storybook.

`schemaVersion: 1` identifies this pilot's shape. The builder checks source
ranges, confined file paths, output destinations, identity, and example IDs.
It is not a general-purpose HTML validator or a finalized cross-component schema.

## Include and highlight are separate

The [default example's metadata](default-counter/example.json) includes:

```json
{
  "file": "example.html",
  "language": "html",
  "include": ["L2-L4"]
}
```

The full HTML includes a layout wrapper. The displayed excerpt omits that
wrapper, shows the label and textarea, and emphasizes only the component tag.
The component's opening and closing tags are highlighted automatically, including
attributes on multiline opening tags, not all their child content. There is no
second copy of the snippet or tag-highlighting ranges to keep in sync.

The [autofill example](address-autofill/example.json) selects several ranges to
retain the native form while omitting its layout-only `div`. The
[authored-output example](authored-counter-progress/example.json) displays both
HTML and CSS. Both files are included in full, so they need only a filename and
syntax:

```json
{
  "file": "styles.css",
  "language": "css"
}
```

For HTML example markup, omitted `highlight` means automatic component-tag
highlighting. For component-specific CSS, JavaScript, and document-registration
sources, omitted `highlight` emphasizes the whole displayed file. Do not list
whole-file ranges to request these defaults.

Use explicit `highlight` only for a selection beyond the automatic component
tags. In a CSS, JavaScript, or registration source, ranges narrow the default
whole-file emphasis. In example HTML, they add emphasis without suppressing the
automatic component tags. The [event example](notification-events/example.json)
includes its whole behavior module but selects just its notification handling
and listener cleanup for emphasis:

```json
{
  "file": "behavior.js",
  "language": "javascript",
  "highlight": ["L10-L35"]
}
```

Use these rules when editing metadata:

- `L4` selects one line. `L3-L7` selects lines 3 through 7, inclusive.
  Do not include a URL fragment's `#`.
- Count lines in the complete, formatted authored file, starting at 1.
  Both `include` and `highlight` use those original coordinates.
- Format source files first, then update ranges. Do not count against an
  extracted snippet, generated wrapper, escaped HTML, or highlighted output.
- Omit `include` for a whole file. An explicit `include` selects a subset and
  must contain at least one range.
- For display, remove the one terminal empty line introduced by a final LF or
  CRLF, if present. Preserve intentional blank lines, indentation, and trailing
  spaces; do not use a blanket whitespace trim. Source coordinates do not change.
- Omit `highlight` for automatic tag highlighting or whole-file emphasis as
  described above. Explicit `highlight` must contain at least one partial
  selection; do not repeat automatic tag ranges or use an empty array.
- List ranges in ascending order, without overlaps. Every range must exist.
  Every highlighted line must also be included.
- Concatenate included ranges in source order. Remove common indentation only
  after selection. Do not insert ellipses, placeholder nodes, or new markup.
- Preserve balanced markup and all references the shown configuration depends
  on. Do not omit a field, counter, progress element, or event output that the
  shown code references.
- Keep required component-tag highlighting automatic. Use extra ranges only for
  selected configuration or integration that needs emphasis; do not highlight
  unrelated scaffolding.
- The static renderer escapes source as text and adds semantic `mark`
  elements for emphasis. Those marks must never enter the live markup.

The builder validates range bounds, ordering, and highlighted-line inclusion.
Models and humans should still inspect the selected lines after every source
edit: valid numbers do not prove the intended lines were selected. Named regions can be added
later if this pilot demonstrates a need; no region syntax is implied here.

## Keep static content static

The demo build emits the full page, including live markup and readable
source, before deployment. Visitors do not need a template runtime, JSON
fetch, or Storybook to see the examples. Optional JavaScript enhances native
HTML rather than creating the example.

The snippets intentionally retain source formatting and attributes such as
`rows`, even where the current handwritten snippets omit them. CSS and JavaScript
remain separate source files. The demo combines their excerpts into one HTML
code panel, wrapping CSS in `style` and behavior modules in `script` for syntax
highlighting. Storybook's source views show the same authored selections.
The combined behavior snippet also calls its setup export with `document` so
it runs when copied to a standalone page. Live hosts pass their narrower example
root and retain teardown; per-file excerpts still show the actual authored module.
These are presentation differences, not changes to the live examples.

For translated examples, apply `lang` to the code container and live container,
not the English heading or explanation. Keep `data-language` for syntax separate
from the human language. Apply `dir` to the live container; do not insert a
language-only wrapper into the displayed snippet.
Matching language and direction inherit from the page root without redundant
attributes; translated and RTL overrides remain explicit. Catalog metadata keeps
each example's language and direction for adapters.

The existing Arabic snippet includes a direction wrapper. Here, `dir: "rtl"`
supplies that context outside the snippet, and the explanation still teaches it.
All translated field labels and plural/message attributes remain authored HTML.
This component's current demos do not use document-global JSON language
configuration; this model does not invent a new localization API.

## Behavior and registration have different lifetimes

[behavior.js](notification-events/behavior.js) exports `mount(root)`, which
receives the live example's containing element and returns a teardown function.
The host calls setup once per mounted instance and teardown before removing or
replacing it. Query within `root`, use `textContent` for event output, and remove
listeners during teardown. Do not use global selectors or reparent live content.

This example preserves the existing event payload display. The added lifecycle
contract makes it usable in a remounting host. The generated demo entry point
calls it with that example's live container, and the Storybook adapter invokes
and disposes it with the rendered example. The output
is not a second live region, and event messages are never interpreted as HTML.

Registration belongs to the document, not to an example's behavior hook.
The main page retains its [local definition import](content/register-local.html).
The CDN pages retain [manual registration](esm-manual-registration/registration.html)
and the [definition helper](unpkg-definition-helper/registration.html).
Their registration fragments are both executable page inputs and displayed
sources, without a second copy of the import code.

The esm.sh URL stays pinned to the current demo's version; unpkg intentionally
uses `latest`, as its explanation states. The retained version updater now also
updates the authored esm.sh registration fragment. The version lifecycle rebuilds
and stages every compiler output plus the authored registration fragment before
the existing tag-push hook. No version bump or publishing command was run for this pilot.

Both CDN examples are marked `storybook: false`: loading a different component
version after a host has registered the same tag would not demonstrate that
version. A future CDN story would need its own document and registration path.
Ordinary stories should use the package's declared registration export instead.

Keep IDs and matching references intact. The current composition uses every
example once per page and has unique IDs. Rendering the same example twice in
one document would require coordinated ID/reference scoping, including behavior
selectors; that transformation is not implemented here.

## Coverage of the current demo

| Current destination                | Example definition                                                      |
| ---------------------------------- | ----------------------------------------------------------------------- |
| Main: `#default-counter`           | [Default counter](default-counter/example.json)                         |
| Main: `#input-beyond-limit`        | Group in [the page index](index.json)                                   |
| Main: `#paste-overrun`             | [Paste a longer message](paste-overrun/example.json)                    |
| Main: `#address-autofill`          | [Saved addresses](address-autofill/example.json)                        |
| Main: `#authored-counter-progress` | [Authored counter and progress](authored-counter-progress/example.json) |
| Main: `#notification-events`       | [Event handling](notification-events/example.json)                      |
| Main: `#profile-styling`           | [Profile introduction](profile-styling/example.json)                    |
| Main: `#french-translation`        | [French translation](french-translation/example.json)                   |
| Main: `#arabic-translation`        | [Arabic translation](arabic-translation/example.json)                   |
| esm.sh: `#esm-manual-registration` | [Manual registration](esm-manual-registration/example.json)             |
| unpkg: `#unpkg-overrun`            | [Definition helper and overrun](unpkg-definition-helper/example.json)   |

The common example stylesheet and the two example-specific stylesheets model
the existing component-owned demo CSS. Shared page layout and code-panel
styling remain in the starter-owned shell.

The builder and the catalog adapter are connected. Package metadata exposes
`./examples/catalog.json` without adding a Storybook runtime dependency. Shared
demo assets, component runtime code, and public component APIs are unchanged.

## Assets and examples that need their own document

The maxlength examples remain inline fragments. The canonical compiler also
supports explicit assets and independent documents; those contexts need separate
adapter validation before enabling them in Storybook.

Declare local assets explicitly in the page index:

```json
{
  "assets": [
    {
      "file": "assets/mountains.svg",
      "output": "examples/assets/mountains.svg"
    }
  ]
}
```

Inputs stay within the example source tree. Outputs must be unique files under
`examples/assets/`; the builder preserves their bytes, including binary files.
Author URLs for their generated location. No dependency directory or entire
source tree is copied. The compiled catalog includes these asset references
for an eventual adapter; it does not embed their contents.

Use document context for examples that own scrolling, navigation, reload,
document-global configuration, or a particular viewport:

```json
{
  "live": {
    "html": "example.html",
    "context": "document",
    "registration": "registration.html"
  },
  "frame": {
    "title": "Save a draft and reload this example",
    "height": 480,
    "openLabel": "Open the draft example separately"
  },
  "storybook": false
}
```

The builder produces `examples/documents/<id>.html` from the example's markup,
styles, behavior, and registration fragment. Each child has its own language,
direction, title, and native markup. Its authored registration URLs resolve from
that child location; `../../define.js` reaches the package root. The static demo
embeds the child using a descriptive iframe title and provides the authored link
to open it separately. Displayed source still teaches component configuration,
not the host's iframe wrapper.

The catalog's additive `documentPath` is relative to the generated `demo/`
directory, matching `behaviorPath`. Neither a child's stylesheet nor its setup
runs in the parent. Unsupported contexts, missing frame labels or registration,
and nonpositive/noninteger heights fail the build.

Keep these spike document examples marked `storybook: false` until the separate
adapter can consume document context and package-relative assets. The existing
inline maxlength catalog and generated demo bytes are unchanged. Pages stages
only the catalog-declared child documents and compiled assets alongside its
existing runtime allowlist; it preserves binary bytes rather than decoding
assets as text. The wrapper spike supplies each other component's explicit
runtime dependencies without migrating its real demo or publishing metadata.

Document context must survive reload at a stable URL; transient `srcdoc` content
is not a substitute for navigation and restoration examples. Do not reload the
demo shell or Storybook manager. Avoid rerendering a frame when switching
Code/Live tabs, or resetting persistence on every mount.

Same-origin frames share local storage. Persistence examples need distinct
authored storage keys and an explicit way to clear their own drafts; they must
not clear unrelated data or erase the state they are demonstrating on teardown.
Neither an iframe nor its height establishes touch-gesture support or
accessibility. The eventual adapter needs browser checks for scrolling, keyboard
access, reload recovery, sizing, and native fallbacks. Sandbox and permissions
policies need a use-case review rather than blanket restrictions or grants.
