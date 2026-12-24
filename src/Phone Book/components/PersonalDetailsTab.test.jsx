import React from "react";
import { render, screen, within } from "@testing-library/react";
import PersonalDetailsTab from "./PersonalDetailsTab";

jest.mock("intl-tel-input/i18n", () => ({ bg: {} }), { virtual: true }); // ES module that jest cannot load

describe("PersonalDetailsTab required-field errors", () => {
  test("shows each required field error below its red-bordered input", () => {
    const errors = {
      prefix: "Prefix is required.",
      firstName: "First name is required.",
      lastName: "Last name is required.",
      gender: "Gender is required.",
      homeBranchId: "Customer home branch is required.",
    };

    render(
      <PersonalDetailsTab
        form={{
          prefix: "",
          firstName: "",
          middleName: "",
          lastName: "",
          gender: "",
          dateOfBirth: "",
          homeBranchId: "",
          customerType: "",
          city: "",
          area: "",
          maritalStatus: "",
          company: "",
          designation: "",
          industry: "",
          department: "",
          customerSince: "",
          source: "",
          assignedAgent: "",
          userId: "",
          priority: "",
          notes: "",
        }}
        setValue={() => {}}
        getFieldError={(field) => errors[field] || ""}
      />,
    );

    Object.entries(errors).forEach(([field, message]) => {
      const errorMessage = screen.getByText(message);
      const fieldContainer = errorMessage.closest("label");
      const control = fieldContainer.querySelector("input, select");

      expect(control).toHaveAttribute("aria-invalid", "true");
      expect(control).toHaveClass("phonebook-personal-field-invalid");
      expect(control).toHaveAttribute("aria-describedby", `${field}-error`);
      expect(errorMessage).toHaveAttribute("role", "alert");
    });
  });
});

describe("PersonalDetailsTab inputs", () => {
  const baseForm = {
    prefix: "Mr.", firstName: "A", middleName: "", lastName: "B", gender: "Male",
    dateOfBirth: "", homeBranchId: "", customerType: "", city: "", area: "",
    maritalStatus: "", customerSince: "",
  };
  const companyTypes = [
    { id: 1, companyTypeName: "Private Limited" },
    { id: 2, companyTypeName: "LLP" },
  ];

  test("Source and User / Customer ID inputs are not shown", () => {
    render(<PersonalDetailsTab form={baseForm} setValue={() => {}} getFieldError={() => ""} />);
    expect(screen.queryByText("Source")).not.toBeInTheDocument();
    expect(screen.queryByText("User / Customer ID")).not.toBeInTheDocument();
  });

  test("company type resets to the placeholder when the next form has none", () => {
    const { rerender } = render(
      <PersonalDetailsTab
        form={{ ...baseForm, companyDetails: { companyType: 2 } }}
        companyType={companyTypes}
        setValue={() => {}}
        getFieldError={() => ""}
      />,
    );
    const select = () =>
      screen.getByRole("option", { name: "Select company type" }).closest("select");
    expect(select().value).toBe("2");

    // "Add contact": blank company details (companyType null or missing)
    rerender(
      <PersonalDetailsTab
        form={{ ...baseForm, companyDetails: { companyType: null } }}
        companyType={companyTypes}
        setValue={() => {}}
        getFieldError={() => ""}
      />,
    );
    expect(select().value).toBe("");
  });

  test("Work info (employer) and Business Ownership (owned company) are separate boxes", () => {
    render(<PersonalDetailsTab form={baseForm} setValue={() => {}} getFieldError={() => ""} />);
    const panel = screen.getByRole("region", { name: "Business ownership details" });
    expect(panel).toHaveClass("phonebook-business-section");
    expect(panel).toHaveClass("phonebook-details-section");
    const work = screen.getByRole("region", { name: "Work info" });
    expect(within(work).getByText("Job title / Designation")).toBeInTheDocument();
    expect(work).not.toHaveClass("phonebook-details-section");
    expect(work).not.toContainElement(panel);
    expect(panel).not.toContainElement(work);
    // Business ownership sits right below Work info (left side); Addresses are separate (right)
    expect(work.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const addresses = screen.getByRole("complementary", { name: "Addresses" });
    expect(addresses).not.toContainElement(panel);
    // the hint is on the title line, not a separate paragraph
    expect(within(work).getByRole("heading")).toHaveTextContent("If they work for a company");
    // Personal details: plain section (title outside), fields in a white bordered box
    const personal = screen.getByRole("region", { name: "Personal details" });
    expect(personal).not.toHaveClass("phonebook-details-section");
    expect(personal.querySelector(".phonebook-personal-box")).not.toBeNull();
  });
});
