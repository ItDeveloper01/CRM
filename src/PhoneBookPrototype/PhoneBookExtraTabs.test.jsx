// PROTOTYPE tests: main flows of the family / documents screens.
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import PhoneBookExtraTabs from "./PhoneBookExtraTabs";
import PrintDocuments from "./PrintDocuments";
import AddDocumentDialog from "./AddDocumentDialog";

// The open Phone Book contact and the rest of the phone book, as PhoneBookRevamp passes them
const contact = { id: 7, firstName: "Daksh", lastName: "Prajapati", gender: "Male", phones: [{ number: "9876543210" }], emails: [{ email: "daksh@example.com" }] };
const contacts = [contact, { id: 11, firstName: "Rohan", lastName: "Kulkarni", phones: [{ number: "9822012345" }] }];

// Each render gets its own contact id: the tabs keep data per contact for the session
let nextId = 100;
const renderPage = (activeTab = "relatives") => {
  const view = render(<PhoneBookExtraTabs activeTab={activeTab} contact={{ ...contact, id: nextId++ }} contacts={contacts} />);
  const fill = screen.queryByRole("button", { name: "Fill sample data" });
  if (fill) fireEvent.click(fill);
  return view;
};

test("renders nothing for the existing Phone Book tabs", () => {
  const { container } = render(<PhoneBookExtraTabs activeTab="details" contact={contact} contacts={contacts} />);
  expect(container).toBeEmptyDOMElement();
});

test("family tab shows relatives with phone book tags and document status", () => {
  renderPage();
  expect(screen.getByText(/Family and relatives \(4\)/)).toBeInTheDocument();
  const aarav = screen.getByText("Aarav Prajapati").closest("div.rounded-xl");
  expect(within(aarav).getByText("Not in phone book")).toBeInTheDocument();
  // Aarav is a child: PAN is not counted, so 3 documents are required
  expect(within(aarav).getByText(/Documents: 1 of 3/)).toBeInTheDocument();
});

test("adding a relative links an existing phone book contact and shows the reverse relation", () => {
  renderPage();
  fireEvent.click(screen.getByRole("button", { name: /Add relative/ }));
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByRole("combobox", { name: /Relation/ }), { target: { value: "Nephew" } });
  expect(within(dialog).getByDisplayValue("Uncle (Daksh)")).toBeInTheDocument();
  fireEvent.change(within(dialog).getByPlaceholderText(/Type at least 2 letters/), { target: { value: "rohan" } });
  fireEvent.click(within(dialog).getByText("Rohan Kulkarni"));
  fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  const card = screen.getByText("Rohan Kulkarni").closest("div.rounded-xl");
  expect(within(card).getByText("In phone book")).toBeInTheDocument();
  expect(within(card).getByText(/Nephew/)).toBeInTheDocument();
});

test("print needs a reason and reports what was printed", () => {
  const onPrinted = jest.fn();
  const open = jest.spyOn(window, "open").mockReturnValue({ document: { open() {}, write() {}, close() {} } });
  render(
    <PrintDocuments
      people={[{ id: "a", name: "Daksh Prajapati", relation: "Self" }]}
      documents={[{ id: "d1", personId: "a", type: "passport", fields: { number: "Z1234567" } }]}
      onPrinted={onPrinted}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /Print 1 document/ }));
  expect(screen.getByRole("alert")).toHaveTextContent(/reason/i);
  expect(onPrinted).not.toHaveBeenCalled();
  fireEvent.change(screen.getByPlaceholderText(/Visa for Dubai/), { target: { value: "Visa for Dubai booking" } });
  fireEvent.click(screen.getByRole("button", { name: /Print 1 document/ }));
  expect(onPrinted).toHaveBeenCalledWith(expect.objectContaining({ reason: "Visa for Dubai booking", documents: [{ person: "Daksh Prajapati", type: "Passport", number: "Z1234567" }] }));
  open.mockRestore();
});

test("manual entry rejects an invalid Aadhaar number", () => {
  const onSave = jest.fn();
  render(<AddDocumentDialog people={[{ id: "a", firstName: "Daksh", lastName: "P", relation: "Self" }]} initialPersonId="a" initialType="aadhaar" onSave={onSave} onClose={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "Enter manually" }));
  fireEvent.change(screen.getByPlaceholderText("12 digits"), { target: { value: "2341 2341 2345" } });
  fireEvent.click(screen.getByRole("button", { name: "Save document" }));
  expect(screen.getByText(/Not a valid Aadhaar number/)).toBeInTheDocument();
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.change(screen.getByPlaceholderText("12 digits"), { target: { value: "2341 2341 2346" } });
  fireEvent.click(screen.getByRole("button", { name: "Save document" }));
  expect(onSave).toHaveBeenCalledWith([expect.objectContaining({ type: "aadhaar", fields: expect.objectContaining({ number: "2341 2341 2346" }) })]);
});

test("auto-read clears the red error left by a wrong manual entry", async () => {
  const reader = require("./documentReader");
  const spy = jest.spyOn(reader, "readDocument").mockResolvedValue({
    ok: true,
    type: "passport",
    fields: [
      { key: "passportNumber", value: "Z1234567", confident: true },
      { key: "surname", value: "PRAJAPATI", confident: true },
    ],
  });
  const { container } = render(<AddDocumentDialog people={[{ id: "a", firstName: "Daksh", lastName: "P", relation: "Self" }]} initialPersonId="a" initialType="passport" onSave={() => {}} onClose={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "Enter manually" }));
  const number = screen.getByLabelText(/Passport number/);
  fireEvent.change(number, { target: { value: "12" } });
  fireEvent.blur(number);
  expect(screen.getByText(/Indian passport numbers are 1 letter and 7 digits/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Upload and auto-read" }));
  const file = new File(["x"], "passport.png", { type: "image/png" });
  fireEvent.change(container.ownerDocument.querySelector('input[type="file"]'), { target: { files: [file] } });
  await screen.findByText(/Filled 2 field\(s\)/);
  expect(screen.getByLabelText(/Passport number/)).toHaveValue("Z1234567");
  expect(screen.queryByText(/Indian passport numbers are 1 letter and 7 digits/)).not.toBeInTheDocument();
  expect(screen.getByLabelText(/Passport number/).className).not.toMatch(/red/);
  spy.mockRestore();
});

describe("Add documents: several at once", () => {
  const people = [{ id: "a", firstName: "Daksh", lastName: "P", relation: "Self" }];
  const upload = (container, file) => fireEvent.change(container.ownerDocument.querySelector('input[type="file"]'), { target: { files: [file] } });

  test("each document type keeps its own image, and all are saved together", async () => {
    const onSave = jest.fn();
    const { container } = render(<AddDocumentDialog people={people} initialPersonId="a" initialType="pan" onSave={onSave} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Enter manually" }));
    upload(container, new File(["x"], "pan.png", { type: "image/png" }));
    await screen.findByAltText("PAN front side");
    fireEvent.change(screen.getByPlaceholderText("ABCDE1234F"), { target: { value: "abcpe1234f" } });

    // Switch to Aadhaar: no image carried over
    fireEvent.click(screen.getByRole("tab", { name: /Aadhaar/ }));
    expect(screen.queryByAltText(/front side/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("12 digits"), { target: { value: "234123412346" } });

    // Back to PAN: its image and number are still there
    fireEvent.click(screen.getByRole("tab", { name: /PAN/ }));
    expect(screen.getByAltText("PAN front side")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("ABCDE1234F")).toHaveValue("abcpe1234f");

    fireEvent.click(screen.getByRole("button", { name: "Save 2 documents" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    const docs = onSave.mock.calls[0][0];
    expect(docs.map((d) => d.type).sort()).toEqual(["aadhaar", "pan"]);
    expect(docs.find((d) => d.type === "pan")).toMatchObject({ fields: { number: "ABCPE1234F" }, frontImage: expect.stringContaining("data:") });
    expect(docs.find((d) => d.type === "aadhaar")).toMatchObject({ fields: { number: "2341 2341 2346" }, frontImage: "" });
  });

  test("nothing is saved while one document has an error; that tab opens", () => {
    const onSave = jest.fn();
    render(<AddDocumentDialog people={people} initialPersonId="a" initialType="pan" onSave={onSave} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Enter manually" }));
    fireEvent.change(screen.getByPlaceholderText("ABCDE1234F"), { target: { value: "ABCPE1234F" } });
    fireEvent.click(screen.getByRole("tab", { name: /Aadhaar/ }));
    fireEvent.change(screen.getByPlaceholderText("12 digits"), { target: { value: "2341 2341 2345" } });
    fireEvent.click(screen.getByRole("tab", { name: /PAN/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save 2 documents" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole("tab", { name: /Aadhaar/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText(/Not a valid Aadhaar number/)).toBeInTheDocument();
    expect(screen.getByText(/Please correct: Aadhaar/)).toBeInTheDocument();
  });

  test("the Aadhaar back side is read for the address", async () => {
    const reader = require("./documentReader");
    const spy = jest.spyOn(reader, "readAadhaarBack").mockResolvedValue({ ok: true, fields: [{ key: "address", value: "Flat 12, Kothrud, Pune 411038" }] });
    const { container } = render(<AddDocumentDialog people={people} initialPersonId="a" initialType="aadhaar" onSave={() => {}} onClose={() => {}} />);
    const back = container.ownerDocument.querySelectorAll('input[type="file"]')[1];
    fireEvent.change(back, { target: { files: [new File(["x"], "back.png", { type: "image/png" })] } });
    expect(await screen.findByDisplayValue("Flat 12, Kothrud, Pune 411038")).toBeInTheDocument();
    spy.mockRestore();
  });
});

describe("Add relative: new person", () => {
  const AddRelativeDialog = require("./AddRelativeDialog").default;
  const main = { id: "7", firstName: "Daksh", lastName: "Prajapati", gender: "Male", homeBranchId: "2" };
  const branches = [{ id: 1, branch: "Mumbai" }, { id: 2, branch: "Pune HO" }];
  const openNew = (onSave) => {
    render(<AddRelativeDialog mainContact={main} branches={branches} countries={[{ countryName: "United Arab Emirates", mobileCode: "+971" }, { countryName: "India", mobileCode: "+91" }]} onSave={onSave} onClose={() => {}} />);
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("combobox", { name: /Relation/ }), { target: { value: "Son" } });
    return dialog;
  };

  test("same required fields as Add contact; +91 by default and the main contact's branch preselected", () => {
    const onSave = jest.fn();
    const dialog = openNew(onSave);
    expect(within(dialog).getByRole("combobox", { name: "Country code" })).toHaveValue("+91");
    expect(within(dialog).getByRole("combobox", { name: /Home branch/ })).toHaveValue("2");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    ["Prefix is required.", "First name is required.", "Last name is required.", "Gender is required."].forEach((m) => expect(within(dialog).getByText(m)).toBeInTheDocument());
    expect(onSave).not.toHaveBeenCalled();
  });

  test("checks the mobile for the chosen country code, and saves it with the code", () => {
    const onSave = jest.fn();
    const dialog = openNew(onSave);
    fireEvent.change(within(dialog).getByRole("combobox", { name: /Prefix/ }), { target: { value: "Master" } });
    fireEvent.change(within(dialog).getByLabelText(/First name/), { target: { value: "Aarav" } });
    fireEvent.change(within(dialog).getByLabelText(/Last name/), { target: { value: "Prajapati" } });
    fireEvent.change(within(dialog).getByRole("combobox", { name: /Gender/ }), { target: { value: "Male" } });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Mobile number" }), { target: { value: "12345" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByRole("combobox", { name: "Country code" }), { target: { value: "+971" } });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Mobile number" }), { target: { value: "501234567" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ firstName: "Aarav", phone: "+971 501234567", countryCode: "+971", relation: "Son" }), expect.anything());
  });

  test("adding to the phone book makes branch and mobile required", () => {
    const onSave = jest.fn();
    const dialog = openNew(onSave);
    fireEvent.click(within(dialog).getByRole("checkbox"));
    fireEvent.change(within(dialog).getByRole("combobox", { name: /Home branch/ }), { target: { value: "" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(within(dialog).getByText("Customer home branch is required.")).toBeInTheDocument();
    expect(within(dialog).getByText("Primary phone number is required.")).toBeInTheDocument();
  });
});

describe("Documents tab: tiles", () => {
  test("one tile per person with counts; document tiles show added, expiring, missing and not needed", () => {
    renderPage("documents");
    expect(screen.getByRole("heading", { name: /^Documents ·/ })).toHaveTextContent("Documents · 8 of 19 collected");
    const daksh = screen.getByRole("region", { name: "Daksh Prajapati documents" });
    expect(within(daksh).getByText("4 / 4")).toBeInTheDocument();
    const aarav = screen.getByRole("region", { name: "Aarav Prajapati documents" });
    expect(within(aarav).getByText("1 / 3")).toBeInTheDocument();
    expect(within(aarav).getByText(/⚠ expires/)).toBeInTheDocument();
    expect(within(aarav).getByText("not needed")).toBeInTheDocument();
    expect(within(aarav).getByRole("button", { name: "Add Aadhaar" })).toBeInTheDocument();
  });

  test("a dashed tile adds that document for that person", () => {
    renderPage("documents");
    const aarav = screen.getByRole("region", { name: "Aarav Prajapati documents" });
    fireEvent.click(within(aarav).getByRole("button", { name: "Add Aadhaar" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("combobox", { name: /Whose documents/ })).toHaveValue("p-aarav");
    expect(within(dialog).getByRole("tab", { name: /Aadhaar/ })).toHaveAttribute("aria-selected", "true");
  });

  test("a filled tile opens the document with the number hidden, and Replace opens the add dialog", () => {
    renderPage("documents");
    const daksh = screen.getByRole("region", { name: "Daksh Prajapati documents" });
    fireEvent.click(within(daksh).getByRole("button", { name: "Open Passport" }));
    const viewer = screen.getByRole("dialog");
    expect(within(viewer).queryByText("Z1234567")).not.toBeInTheDocument();
    fireEvent.click(within(viewer).getByRole("button", { name: "Show full number" }));
    expect(within(viewer).getByText("Z1234567")).toBeInTheDocument();
    fireEvent.click(within(viewer).getByRole("button", { name: /Replace/ }));
    expect(within(screen.getByRole("dialog")).getByRole("tab", { name: /Passport/ })).toHaveAttribute("aria-selected", "true");
  });
});

describe("Reuse: document components in another form (e.g. lead generation)", () => {
  const { AddDocumentDialog: Reused } = require("./documents");
  const lead = [{ id: "lead", firstName: "Asha", lastName: "Rao", relation: "Lead" }];

  test("inline inside a form: no pop-up, no person picker, only the chosen types, Enter does not submit", () => {
    const onSubmit = jest.fn((e) => e.preventDefault());
    const onSave = jest.fn();
    render(<form onSubmit={onSubmit}><Reused inline people={lead} docTypes={["passport", "aadhaar"]} title="Traveller documents" onSave={onSave} onClose={() => {}} /></form>);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Traveller documents" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: /Whose documents/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual([expect.stringMatching(/^Passport/), expect.stringMatching(/^Aadhaar/)]);

    fireEvent.click(screen.getByRole("button", { name: "Enter manually" }));
    const number = screen.getByLabelText(/Passport number/);
    fireEvent.change(number, { target: { value: "Z1234567" } });
    fireEvent.keyDown(number, { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "Save document" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onSave).toHaveBeenCalledWith([expect.objectContaining({ personId: "lead", type: "passport", fields: expect.objectContaining({ number: "Z1234567" }) })]);
  });

  test("required stars are red", () => {
    render(<Reused inline people={lead} onSave={() => {}} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Enter manually" }));
    const star = screen.getByText((_, el) => el?.tagName === "SPAN" && el.textContent === "*");
    expect(star).toHaveClass("text-red-600");
  });
});

describe("More document types, several photos, extra pages, masked Aadhaar", () => {
  test("an infant needs a birth certificate; optional documents and second photos show as tiles", () => {
    renderPage("documents");
    const anaya = screen.getByRole("region", { name: "Anaya Prajapati documents" });
    expect(within(anaya).getByText("0 / 4")).toBeInTheDocument();
    expect(within(anaya).getByRole("button", { name: "Add Birth certificate" })).toBeInTheDocument();
    const daksh = screen.getByRole("region", { name: "Daksh Prajapati documents" });
    expect(within(daksh).getByRole("button", { name: "Open Driving licence" })).toBeInTheDocument();
    expect(within(daksh).getAllByRole("button", { name: /^Open Photo · / })).toHaveLength(2);
    expect(within(daksh).queryByRole("button", { name: "Add Birth certificate" })).not.toBeInTheDocument();
  });

  test("two photo sizes and an other document are saved together", () => {
    renderPage("documents");
    const daksh = screen.getByRole("region", { name: "Daksh Prajapati documents" });
    fireEvent.click(within(daksh).getByRole("button", { name: /Add more documents/ }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Enter manually" }));
    const png = () => new File(["x"], "p.png", { type: "image/png" });

    fireEvent.click(within(dialog).getByRole("tab", { name: /^Photo/ }));
    return (async () => {
      fireEvent.change(within(dialog).getByLabelText("Photo front side"), { target: { files: [png()] } });
      await waitFor(() => expect(within(dialog).getByAltText("Photo front side")).toBeInTheDocument());
      fireEvent.change(within(dialog).getByLabelText(/Size \/ country/), { target: { value: "Schengen 35 x 45 mm" } });
      fireEvent.click(within(dialog).getByRole("button", { name: /Add another photo/ }));
      fireEvent.change(within(dialog).getByLabelText("Photo front side"), { target: { files: [png()] } });
      await waitFor(() => expect(within(dialog).getByAltText("Photo front side")).toBeInTheDocument());
      fireEvent.change(within(dialog).getByLabelText(/Size \/ country/), { target: { value: "Canada 50 x 70 mm" } });

      fireEvent.click(within(dialog).getByRole("tab", { name: /^Other document/ }));
      fireEvent.change(within(dialog).getByLabelText(/Document name/), { target: { value: "Marriage certificate" } });
      fireEvent.change(within(dialog).getByLabelText("Add page"), { target: { files: [png()] } });
      await waitFor(() => expect(within(dialog).getByRole("button", { name: /Remove Next page/ })).toBeInTheDocument());

      fireEvent.click(within(dialog).getByRole("button", { name: "Save 3 documents" }));
      expect(within(daksh).getAllByRole("button", { name: /^Open Photo · / })).toHaveLength(4);
      expect(within(daksh).getByRole("button", { name: "Open Marriage certificate" })).toBeInTheDocument();
    })();
  });

  test("passport extra pages are kept and shown", async () => {
    renderPage("documents");
    const daksh = screen.getByRole("region", { name: "Daksh Prajapati documents" });
    fireEvent.click(within(daksh).getByRole("button", { name: "Open Passport" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /Replace/ }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Enter manually" }));
    fireEvent.change(within(dialog).getByLabelText(/Passport number/), { target: { value: "Z7654321" } });
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Page name" }), { target: { value: "Inner left page" } });
    fireEvent.change(within(dialog).getByLabelText("Add page"), { target: { files: [new File(["x"], "p.png", { type: "image/png" })] } });
    await waitFor(() => expect(within(dialog).getByAltText("Inner left page")).toBeInTheDocument());
    fireEvent.click(within(dialog).getByRole("button", { name: "Save document" }));
    fireEvent.click(within(daksh).getByRole("button", { name: "Open Passport" }));
    expect(within(screen.getByRole("dialog")).getByAltText("Inner left page")).toBeInTheDocument();
  });

  test("a masked Aadhaar is accepted and marked", () => {
    renderPage("documents");
    const aarav = screen.getByRole("region", { name: "Aarav Prajapati documents" });
    fireEvent.click(within(aarav).getByRole("button", { name: "Add Aadhaar" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Enter manually" }));
    fireEvent.change(within(dialog).getByLabelText(/Aadhaar number/), { target: { value: "xxxx xxxx 4321" } });
    expect(within(dialog).getByText(/Masked Aadhaar: only the last 4 digits/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save document" }));
    expect(within(aarav).getByRole("button", { name: "Open Aadhaar" })).toHaveTextContent("✓ masked");
  });
});

describe("Fixes: removing photos, keeping uploads, passport names", () => {
  const png = () => new File(["x"], "p.png", { type: "image/png" });

  test("a photo can be removed from the list of photos", async () => {
    renderPage("documents");
    const daksh = screen.getByRole("region", { name: "Daksh Prajapati documents" });
    fireEvent.click(within(daksh).getByRole("button", { name: /Add more documents/ }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Enter manually" }));
    fireEvent.click(within(dialog).getByRole("tab", { name: /^Photo/ }));
    fireEvent.change(within(dialog).getByLabelText(/Size \/ country/), { target: { value: "UK 35 x 45 mm" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /Add another photo/ }));
    fireEvent.change(within(dialog).getByLabelText(/Size \/ country/), { target: { value: "Canada 50 x 70 mm" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove UK 35 x 45 mm" }));
    expect(within(dialog).queryByRole("button", { name: "UK 35 x 45 mm" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Canada 50 x 70 mm" })).toHaveAttribute("aria-pressed", "true");
    expect(within(dialog).getByLabelText(/Size \/ country/)).toHaveValue("Canada 50 x 70 mm");
  });

  test("choosing + New family member and cancelling brings back what was uploaded", async () => {
    renderPage("documents");
    fireEvent.click(screen.getByRole("button", { name: /Add documents/ }));
    let dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("combobox", { name: /Whose documents/ }), { target: { value: "self" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Enter manually" }));
    fireEvent.change(within(dialog).getByLabelText("Passport front side"), { target: { files: [png()] } });
    await waitFor(() => expect(within(dialog).getByAltText("Passport front side")).toBeInTheDocument());
    fireEvent.change(within(dialog).getByLabelText(/Passport number/), { target: { value: "Z7654321" } });

    fireEvent.change(within(dialog).getByRole("combobox", { name: /Whose documents/ }), { target: { value: "__new_member__" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));

    dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Add documents" })).toBeInTheDocument();
    expect(within(dialog).getByAltText("Passport front side")).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/Passport number/)).toHaveValue("Z7654321");
    expect(within(dialog).getByRole("combobox", { name: /Whose documents/ })).toHaveValue("self");
  });

  test("closing with unsaved documents asks first", () => {
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    renderPage("documents");
    fireEvent.click(screen.getByRole("button", { name: /Add documents/ }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Enter manually" }));
    fireEvent.change(within(dialog).getByLabelText(/Passport number/), { target: { value: "Z7654321" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/not saved/));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    confirm.mockRestore();
  });
});

test("family cards show every document on file, not only the four main ones", () => {
  renderPage("relatives");
  const card = (name) => screen.getByText(name, { exact: false, selector: "p" }).closest("div.rounded-xl");
  const daksh = card("Daksh Prajapati");
  expect(within(daksh).getByText("Photo ×2")).toBeInTheDocument();
  expect(within(daksh).getByText("Driving licence")).toBeInTheDocument();
  expect(within(daksh).getByRole("button", { name: "Add more" })).toBeInTheDocument();
  expect(within(card("Ramesh Prajapati")).getByText("Voter ID")).toBeInTheDocument();
  expect(within(card("Anaya Prajapati")).getByText("Birth certificate")).toBeInTheDocument();
});
