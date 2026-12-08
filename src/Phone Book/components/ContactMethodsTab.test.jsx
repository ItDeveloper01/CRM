import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import ContactMethodsTab from "./ContactMethodsTab";

describe("ContactMethodsTab", () => {
  const props = {
    form: {
      id: "1",
      phones: [
        { type: "Primary", countryCode: "+91", number: "9876543210", whatsapp: true },
      ],
      emails: [{ type: "Primary", email: "person@example.com" }],
      emergencyContacts: [],
    },
    countries: [
      { countryName: "India", countryCode: "IN", mobileCode: "+91" },
    ],
    setValue: jest.fn(),
    updatePhoneValue: jest.fn(),
    checkPhoneMatches: jest.fn(),
    updateEmergencyContactValue: jest.fn(),
    addEmergencyContact: jest.fn(),
    removeEmergencyContact: jest.fn(),
    getFieldError: () => "",
  };

  test("renders all phone and email rows and the emergency contacts grid", () => {
    render(<ContactMethodsTab {...props} />);

    expect(screen.getByText("Phone numbers and email addresses")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Dialing code" })).toBeInTheDocument();
    // Primary row carries the red mandatory star
    expect(screen.getByRole("rowheader", { name: "Primary *" })).toBeInTheDocument();
    expect(screen.getByLabelText("Primary phone number")).toHaveAttribute("aria-required", "true");
    expect(screen.getByLabelText("Secondary phone number")).not.toHaveAttribute("aria-required");
    expect(screen.getByRole("rowheader", { name: "Secondary" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "Work" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "Office" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "Other" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("person@example.com")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Emergency contacts" })).toBeInTheDocument();
  });

  test("keeps country codes clearable and updates the phone number field", () => {
    render(<ContactMethodsTab {...props} />);

    fireEvent.click(screen.getByRole("button", { name: "Clear Primary dialing code" }));
    expect(props.updatePhoneValue).toHaveBeenCalledWith("Primary", "countryCode", null);

    fireEvent.change(screen.getByRole("textbox", { name: "Primary phone number" }), {
      target: { value: "9876500000" },
    });
    expect(props.updatePhoneValue).toHaveBeenCalledWith("Primary", "number", "9876500000");
  });

  describe("dialing-code list", () => {
    // "9" matches all four; sorted by name: Afghanistan, India, Pakistan, Sri Lanka
    const manyCountries = [
      { countryName: "India", countryCode: "IN", mobileCode: "+91" },
      { countryName: "Pakistan", countryCode: "PK", mobileCode: "+92" },
      { countryName: "Afghanistan", countryCode: "AF", mobileCode: "+93" },
      { countryName: "Sri Lanka", countryCode: "LK", mobileCode: "+94" },
    ];

    const openSecondaryList = () => {
      const updatePhoneValue = jest.fn();
      render(
        <ContactMethodsTab
          {...props}
          countries={manyCountries}
          updatePhoneValue={updatePhoneValue}
        />,
      );
      const input = screen.getByRole("combobox", { name: /Secondary dialing code/ });
      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: "9" } });
      return { input, updatePhoneValue };
    };

    const activeOption = () =>
      document.querySelector('.phonebook-country-options [data-active="true"]');

    test("Enter picks the first match right after typing", () => {
      const { input, updatePhoneValue } = openSecondaryList();

      expect(activeOption()).toHaveTextContent("Afghanistan");
      fireEvent.keyDown(input, { key: "Enter" });

      expect(updatePhoneValue).toHaveBeenCalledWith("Secondary", "countryCode", "+93");
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    });

    test("arrow keys move the highlight and wrap around", () => {
      const { input, updatePhoneValue } = openSecondaryList();

      fireEvent.keyDown(input, { key: "ArrowDown" });
      fireEvent.keyDown(input, { key: "ArrowDown" });
      expect(activeOption()).toHaveTextContent("Pakistan");
      expect(input).toHaveAttribute("aria-activedescendant", activeOption().id);

      fireEvent.keyDown(input, { key: "ArrowUp" });
      fireEvent.keyDown(input, { key: "ArrowUp" });
      fireEvent.keyDown(input, { key: "ArrowUp" });
      expect(activeOption()).toHaveTextContent("Sri Lanka");

      fireEvent.keyDown(input, { key: "Enter" });
      expect(updatePhoneValue).toHaveBeenCalledWith("Secondary", "countryCode", "+94");
    });

    test("Escape closes the list without picking", () => {
      const { input, updatePhoneValue } = openSecondaryList();

      fireEvent.keyDown(input, { key: "Escape" });

      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
      expect(updatePhoneValue).not.toHaveBeenCalledWith(
        "Secondary",
        "countryCode",
        expect.anything(),
      );
    });

    test("scrolling the list keeps it open; scrolling the page closes it", () => {
      openSecondaryList();
      const list = screen.getByRole("listbox");

      fireEvent.scroll(list);
      expect(screen.getByRole("listbox")).toBeInTheDocument();

      fireEvent.scroll(window);
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    });
  });

  test("phone number keeps digits only (typed or pasted text is dropped)", () => {
    const updatePhoneValue = jest.fn();
    render(<ContactMethodsTab {...props} updatePhoneValue={updatePhoneValue} />);

    fireEvent.change(screen.getByLabelText("Primary phone number"), {
      target: { value: "98ab76-54 32x10" },
    });

    expect(updatePhoneValue).toHaveBeenLastCalledWith("Primary", "number", "9876543210");
  });

  test("lists every country (no 20 cap) and opens on the saved code", () => {
    // 30 countries; India (+91, the saved code) is the 26th
    const many = Array.from({ length: 30 }, (_, i) => ({
      countryName: `Country ${String(i).padStart(2, "0")}`,
      countryCode: `C${i}`,
      mobileCode: `+${200 + i}`,
    }));
    many.splice(25, 0, { countryName: "India", countryCode: "IN", mobileCode: "+91" });
    render(<ContactMethodsTab {...props} countries={many} />);

    fireEvent.focus(screen.getByRole("combobox", { name: /Primary dialing code/ }));

    const listbox = document.getElementById("phonebook-country-options-primary");
    expect(listbox.querySelectorAll('[role="option"]')).toHaveLength(31);
    expect(listbox.querySelector('[data-active="true"]')).toHaveTextContent("India");
  });
});
