import React, { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import AddressPanel from "./AddressPanel";
import PersonalDetailsTab from "./PersonalDetailsTab";

const cityAreas = { Pune: ["Kothrud", "Baner"], Mumbai: ["Andheri"] };

function Harness({ initial = [], onChange = () => {} }) {
  const [addresses, setAddresses] = useState(initial);
  return (
    <AddressPanel
      addresses={addresses}
      cityAreas={cityAreas}
      setAddresses={(next) => {
        setAddresses(next);
        onChange(next);
      }}
    />
  );
}

const cardFor = (name) =>
  screen.getAllByRole("listitem").find((li) => within(li).queryByText(name));
const field = (label) => screen.getByLabelText(label, { selector: "input" });

describe("AddressPanel", () => {
  test("adds a first address as primary after checking City and Pincode", () => {
    const onChange = jest.fn();
    render(<Harness onChange={onChange} />);
    expect(screen.getByText("No address added yet.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "＋ Add address" }));
    fireEvent.change(field("Pincode"), { target: { value: "41a10" } });
    expect(field("Pincode").value).toBe("4110");
    fireEvent.click(screen.getByRole("button", { name: "Add address" }));
    expect(screen.getByText("City is required.")).toBeInTheDocument();
    expect(screen.getByText("Pincode must be 6 digits.")).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.change(field("Flat / House no., Building"), { target: { value: "B-302, Sai Residency" } });
    fireEvent.change(field("City *"), { target: { value: "Pune" } });
    fireEvent.change(field("Area"), { target: { value: "Kothrud" } });
    fireEvent.change(field("Pincode"), { target: { value: "411038" } });
    fireEvent.click(screen.getByRole("button", { name: "Add address" }));

    const saved = onChange.mock.calls.at(-1)[0];
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ addressType: "Home", city: "Pune", area: "Kothrud", pinCode: "411038", isPrimary: true });
    const card = cardFor("Home");
    expect(within(card).getByText("Primary")).toBeInTheDocument();
    expect(within(card).getByText("Kothrud")).toBeInTheDocument();
    expect(within(card).getByText("Pune, 411038")).toBeInTheDocument();
  });

  test("a custom address name is required and the radio changes the primary address", () => {
    const onChange = jest.fn();
    render(
      <Harness
        onChange={onChange}
        initial={[{ id: "a1", addressType: "Home", city: "Pune", area: "Baner", isPrimary: true }]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "＋ Add address" }));
    fireEvent.click(screen.getByRole("radio", { name: "Other" }));
    fireEvent.change(field("City *"), { target: { value: "Mumbai" } });
    fireEvent.click(screen.getByRole("button", { name: "Add address" }));
    expect(screen.getByText("Give the address a name.")).toBeInTheDocument();

    fireEvent.change(field("Address name"), { target: { value: "Mumbai flat" } });
    fireEvent.click(screen.getByRole("button", { name: "Add address" }));
    expect(onChange.mock.calls.at(-1)[0].map((a) => [a.addressType, a.isPrimary]))
      .toEqual([["Home", true], ["Mumbai flat", false]]);

    fireEvent.click(screen.getByRole("radio", { name: "Use Mumbai flat as primary address" }));
    expect(onChange.mock.calls.at(-1)[0].map((a) => a.isPrimary)).toEqual([false, true]);
  });

  test("removing the primary address makes the next one primary", () => {
    const confirmSpy = jest.spyOn(window, "confirm").mockReturnValue(true);
    const onChange = jest.fn();
    render(
      <Harness
        onChange={onChange}
        initial={[
          { id: "a1", addressType: "Home", city: "Pune", isPrimary: true },
          { id: "a2", addressType: "Office", city: "Mumbai", isPrimary: false },
        ]}
      />,
    );
    const homeCard = cardFor("Home");
    fireEvent.click(within(homeCard).getByRole("button", { name: "Remove" }));
    expect(onChange.mock.calls.at(-1)[0]).toEqual([
      expect.objectContaining({ id: "a2", isPrimary: true }),
    ]);
    confirmSpy.mockRestore();
  });

  test("add address opens in a popup that Esc closes without saving", () => {
    const onChange = jest.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "＋ Add address" }));
    const dialog = screen.getByRole("dialog", { name: "Add address" });
    expect(within(dialog).getByLabelText("City *", { selector: "input" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  test("blank placeholder addresses are not shown as cards", () => {
    render(<Harness initial={[{ id: "address_1", addressType: "Home", country: "India", isPrimary: true }]} />);
    expect(screen.getByText("No address added yet.")).toBeInTheDocument();
  });
});

describe("Personal details layout", () => {
  test("name fields come first and City/Area moved to the address panel", () => {
    render(
      <PersonalDetailsTab
        form={{ firstName: "", lastName: "", addresses: [], companyDetails: {} }}
        setValue={() => {}}
        setCompanyDetail={() => {}}
        cityAreas={cityAreas}
      />,
    );
    const personal = screen.getByRole("region", { name: "Personal details" });
    // eslint-disable-next-line testing-library/no-node-access
    const labels = Array.from(personal.querySelectorAll("label > span:first-child"))
      .slice(0, 4)
      .map((el) => el.textContent.replace("*", "").trim());
    expect(labels).toEqual(["Prefix", "First name", "Middle name", "Last name"]);
    expect(within(personal).queryByText("Select city")).not.toBeInTheDocument();
    // Customer category now sits next to the profile tabs, not in this grid
    expect(within(personal).queryByText("Customer category")).not.toBeInTheDocument();
    // LAYOUT 2026-12-16: Customer since is back here, next to Customer home branch (third row)
    const branchRow = within(personal).getByText("Customer since").closest(".phonebook-branch-row");
    expect(branchRow).toHaveTextContent(/Customer home branch/);
    // Gender, Date of birth and Marital status share the second row
    const personRow = within(personal).getByText("Marital status").closest(".phonebook-person-row");
    expect(personRow).toHaveTextContent(/Gender/);
    expect(personRow).toHaveTextContent(/Date of birth/);
    // One column, top to bottom: Personal details, Addresses, Work info, Business ownership
    const addresses = screen.getByRole("complementary", { name: "Addresses" });
    const work = screen.getByRole("region", { name: "Work info" });
    const business = screen.getByRole("region", { name: "Business ownership details" });
    const follows = (x, y) => Boolean(x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(personal, addresses)).toBe(true);
    expect(follows(addresses, work)).toBe(true);
    expect(follows(work, business)).toBe(true);
    expect(work).not.toContainElement(addresses);
  });

  test("a wedding anniversary is asked only for married contacts", () => {
    const maritalStatus = [{ id: 1, maritalStatusName: "Single" }, { id: 2, maritalStatusName: "Married" }, { id: 3, maritalStatusName: "Unmarried" }];
    const props = { setValue: () => {}, setCompanyDetail: () => {}, cityAreas, maritalStatus };
    const form = (status) => ({ firstName: "", lastName: "", addresses: [], companyDetails: {}, maritalStatus: status });
    const { rerender } = render(<PersonalDetailsTab {...props} form={form(1)} />);
    expect(screen.queryByText("Wedding anniversary")).not.toBeInTheDocument();
    rerender(<PersonalDetailsTab {...props} form={form(2)} />);
    expect(screen.getByText("Wedding anniversary").closest(".phonebook-person-row")).toBeInTheDocument();
    rerender(<PersonalDetailsTab {...props} form={form(3)} />);
    expect(screen.queryByText("Wedding anniversary")).not.toBeInTheDocument();
  });
});
