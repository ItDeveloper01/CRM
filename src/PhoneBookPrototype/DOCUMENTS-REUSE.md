# Reusing the document components

Everything is exported from `documents.js`. These components do not use Phone Book code or
sample data, so they can go into any screen, for example the lead generation form.

```js
import { AddDocumentDialog, DocumentTiles, PrintDocuments } from "../PhoneBookPrototype/documents";
```

## Add documents inside a lead form (no pop-up)

```jsx
<AddDocumentDialog
  inline                                  // sits in the page; Enter does not submit the lead form
  people={[{ id: "lead", firstName: lead.firstName, lastName: lead.lastName, relation: "Lead" }]}
  docTypes={["passport", "aadhaar"]}      // only what this form needs (default: all)
  title="Traveller documents"
  onSave={(docs) => setLeadDocuments(docs)}
  onClose={() => setShowDocs(false)}
/>
```

With one person, no "Whose documents?" picker is shown. Without `onNewMember`, there is no
"+ New family member" option.

## Show what has been collected

```jsx
<DocumentTiles
  people={travellers}                     // [{ id, firstName, lastName, relation, dob }]
  documents={docs}
  requests={{}}                           // { "personId:type": "dd-mm-yyyy" } when requested
  printLog={[]}
  onAdd={(personId, type) => ...}         // dashed tile or "+ Add documents"
  onRemove={(doc) => ...}
  onPrint={(docIds) => ...}               // open <PrintDocuments> with these
  onRequest={() => ...}                   // optional "Request missing" button
/>
```

## Print with a reason

```jsx
<PrintDocuments
  people={[{ id, name, relation }]}
  documents={docs}
  context="Lead · Dubai package"          // shown on the page and in the log
  printedBy={user.name}
  onPrinted={(entry) => saveAuditLog(entry)}   // { at, by, reason, context, documents }
  onClose={...}
/>
```

## Document object

```js
{ id, personId, type: "passport" | "aadhaar" | "pan" | "photo",
  fields: { number, ... },                // keys per type: DOC_FIELDS in documentConfig.js
  frontImage, backImage,                  // data URLs today; file paths once stored on the server
  source: "auto-read" | "manual", addedOn: "dd-mm-yyyy" }
```

To add a document type (e.g. visa), add it to `DOC_TYPES` and `DOC_FIELDS` in `documentConfig.js`.
Types marked `multiple` (Photo, Other document) can be added several times per person; `pages` on a
document holds extra page images (`[{ label, image }]`), e.g. a passport's inner left page or visa pages.
