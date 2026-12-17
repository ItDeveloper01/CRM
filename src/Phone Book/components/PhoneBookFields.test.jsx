import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { SelectInput, TextInput } from "./PhoneBookFields";

test("a filled text box shows its full value as a tooltip; an empty one has none", () => {
  const { rerender } = render(<TextInput aria-label="Industry" value="Information Technology" onChange={() => {}} />);
  expect(screen.getByLabelText("Industry")).toHaveAttribute("title", "Information Technology");
  rerender(<TextInput aria-label="Industry" value="" onChange={() => {}} />);
  expect(screen.getByLabelText("Industry")).not.toHaveAttribute("title");
});

test("a dropdown shows the selected option's text as a tooltip and still calls its own handlers", () => {
  const onFocus = jest.fn();
  render(
    <SelectInput aria-label="Branch" value="2" onChange={() => {}} onFocus={onFocus}>
      <option value="">Select</option>
      <option value="2">Pimpri Chinchwad Head Office</option>
    </SelectInput>,
  );
  const select = screen.getByLabelText("Branch");
  fireEvent.mouseEnter(select);
  expect(select).toHaveAttribute("title", "Pimpri Chinchwad Head Office");
  fireEvent.focus(select);
  expect(onFocus).toHaveBeenCalled();
});
