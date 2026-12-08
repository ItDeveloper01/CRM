import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import EmergencyContactsGrid from "./EmergencyContactsGrid";

describe("EmergencyContactsGrid dialing-code list", () => {
  // "9" matches all four; list order = the countries order given
  const countries = [
    { countryName: "India", countryCode: "IN", mobileCode: "+91" },
    { countryName: "Pakistan", countryCode: "PK", mobileCode: "+92" },
    { countryName: "Afghanistan", countryCode: "AF", mobileCode: "+93" },
    { countryName: "Sri Lanka", countryCode: "LK", mobileCode: "+94" },
  ];

  const renderGrid = (rows = [{ countryCode: "", phone: "" }]) => {
    const updateValue = jest.fn();
    render(
      <EmergencyContactsGrid
        rows={rows}
        countries={countries}
        relations={[]}
        updateValue={updateValue}
        addRow={jest.fn()}
        removeRow={jest.fn()}
      />,
    );
    const input = screen.getByRole("combobox", {
      name: "Emergency contact 1 country code",
    });
    return { input, updateValue };
  };

  const typeNine = (input) => {
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "9" } });
  };

  const activeOption = () =>
    document.querySelector('.phonebook-country-options [data-active="true"]');

  test("Enter picks the first match right after typing (several matches)", () => {
    const { input, updateValue } = renderGrid();
    typeNine(input);

    expect(within(screen.getByRole("listbox")).getAllByRole("option")).toHaveLength(4);
    expect(activeOption()).toHaveTextContent("India");
    fireEvent.keyDown(input, { key: "Enter" });

    expect(updateValue).toHaveBeenCalledWith(0, "countryCode", "+91");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  test("arrow keys move the highlight and wrap around", () => {
    const { input, updateValue } = renderGrid();
    typeNine(input);

    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(activeOption()).toHaveTextContent("Afghanistan");
    expect(input).toHaveAttribute("aria-activedescendant", activeOption().id);

    fireEvent.keyDown(input, { key: "ArrowUp" });
    fireEvent.keyDown(input, { key: "ArrowUp" });
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(activeOption()).toHaveTextContent("Sri Lanka");

    fireEvent.keyDown(input, { key: "Enter" });
    expect(updateValue).toHaveBeenCalledWith(0, "countryCode", "+94");
  });

  test("opening starts on the saved code", () => {
    const { input } = renderGrid([{ countryCode: "+92", phone: "" }]);
    fireEvent.focus(input);

    expect(activeOption()).toHaveTextContent("Pakistan");
  });

  test("Escape closes the list without picking", () => {
    const { input, updateValue } = renderGrid();
    typeNine(input);

    fireEvent.keyDown(input, { key: "Escape" });

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(updateValue).not.toHaveBeenCalled();
  });

  test("pressing on the list (e.g. its scrollbar) doesn't take focus away", () => {
    const { input } = renderGrid();
    typeNine(input);

    const notCancelled = fireEvent.mouseDown(screen.getByRole("listbox"));

    expect(notCancelled).toBe(false); // default prevented, so the input keeps focus
    fireEvent.scroll(screen.getByRole("listbox"));
    expect(screen.getByRole("listbox")).toBeInTheDocument();
  });

  test("emergency phone keeps digits only", () => {
    const { updateValue } = renderGrid();

    fireEvent.change(screen.getByLabelText("Emergency contact 1 phone"), {
      target: { value: "+91 abc 98765" },
    });

    expect(updateValue).toHaveBeenLastCalledWith(0, "phone", "9198765");
  });
});
