// Release V9 · the quote feature switched on or off
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import QuoteModuleOnly from "./QuoteModuleOnly";
import QuoteModuleSwitch from "./QuoteModuleSwitch";
import * as api from "../api/quoteRequestApi";

jest.mock("intl-tel-input/i18n", () => ({}), { virtual: true });
const mockShowMessage = jest.fn();
jest.mock("../Notification", () => ({ useMessageBox: () => ({ showMessage: mockShowMessage }) }));
let mockToken = "t";
jest.mock("../SessionContext", () => ({ useGetSessionUser: () => ({ user: { token: mockToken } }) }));
jest.mock("../api/quoteRequestApi");

const screens = <><QuoteModuleSwitch /><QuoteModuleOnly fallback={<p>Yet to Build</p>}><p>Quotes</p></QuoteModuleOnly></>;
let login = 0;
beforeEach(() => {
  jest.resetAllMocks();
  mockToken = `login${++login}`; // a new login asks again
});

test("off: screens are hidden; switching on shows them at once, a renewed login keeps them", async () => {
  api.getQuoteModule.mockResolvedValue({ isOn: false });
  api.saveQuoteModule.mockResolvedValue({ isOn: true });
  const { rerender } = render(screens);
  expect(await screen.findByText("Yet to Build")).toBeTruthy();
  const button = screen.getByRole("switch", { name: "Operations quote feature" });
  expect(button.getAttribute("aria-checked")).toBe("false");
  expect(api.getQuoteModule).toHaveBeenCalledTimes(1);
  fireEvent.click(button);
  expect(await screen.findByText("Quotes")).toBeTruthy();
  expect(api.saveQuoteModule).toHaveBeenCalledWith(true, mockToken);
  expect(mockShowMessage.mock.calls[0][0]).toMatch(/feature is on/);

  api.getQuoteModule.mockReturnValue(new Promise(() => {}));
  mockToken = "renewed";
  rerender(<div>{screens}</div>);
  expect(screen.getByText("Quotes")).toBeTruthy();
});

test("refused: stays as it was and says why", async () => {
  api.getQuoteModule.mockResolvedValue({ isOn: false });
  api.saveQuoteModule.mockRejectedValue(new Error("run the scripts first"));
  render(screens);
  await screen.findByText("Yet to Build");
  fireEvent.click(screen.getByRole("switch"));
  await waitFor(() => expect(mockShowMessage).toHaveBeenCalledWith("run the scripts first", "ERROR"));
  expect(screen.getByText("Yet to Build")).toBeTruthy();
});
