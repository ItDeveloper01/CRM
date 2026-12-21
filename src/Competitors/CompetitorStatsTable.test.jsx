// Release V8 · Competitor losses: the "Lost to competitors" table under Reason Stats.
import { render, screen, waitFor, within } from "@testing-library/react";
import CompetitorStatsTable from "./CompetitorStatsTable";
import { getCompetitorsForLostEnquiries } from "./competitorApi";

jest.mock("./competitorApi", () => ({ getCompetitorsForLostEnquiries: jest.fn() }));

const lost = [
  { categoryName: "Holiday", categoryId: 2 }, { categoryName: "Holiday", categoryId: 2017 },
  { categoryName: "Holiday", categoryId: 1 }, { categoryName: "VISA", categoryId: 5 },
];
const postponed = [{ categoryName: "Holiday", categoryId: 2019 }];

describe("CompetitorStatsTable", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => { jest.useRealTimers(); jest.resetAllMocks(); });

  it("counts lost and postponed per competitor, biggest first, with older entries apart", async () => {
    getCompetitorsForLostEnquiries.mockResolvedValue([
      { enquiryType: "Holiday", enquiryId: 2, lossStatus: "Lost", competitor: "Thomas Cook India", isOnList: true },
      { enquiryType: "Holiday", enquiryId: 2017, lossStatus: "Lost", competitor: "Thomas Cook India", isOnList: true },
      { enquiryType: "Holiday", enquiryId: 2019, lossStatus: "Postponed", competitor: "Thomas Cook India", isOnList: true },
      { enquiryType: "Holiday", enquiryId: 1, lossStatus: "Lost", competitor: "Cleartrip", isOnList: true },
    ]);
    render(<CompetitorStatsTable token="t" lostRows={lost} postponedRows={postponed} competitorReasonLost={4} competitorReasonPostponed={1} />);
    jest.advanceTimersByTime(300);
    await waitFor(() => expect(screen.getByText("Thomas Cook India")).toBeInTheDocument());

    // the screen's own enquiries are sent, so the dates and users match the reason charts
    expect(getCompetitorsForLostEnquiries).toHaveBeenCalledWith(
      expect.arrayContaining([{ categoryName: "VISA", categoryId: 5 }, { categoryName: "Holiday", categoryId: 2019 }]), "t", expect.anything());

    const rows = screen.getAllByRole("row");
    const thomas = within(rows[1]);
    expect(thomas.getByText("Thomas Cook India")).toBeInTheDocument();
    expect(rows[1].textContent).toMatch(/Thomas Cook India2 *1 *3/);
    expect(rows[1].textContent).toMatch(/75%/);
    expect(rows[2].textContent).toMatch(/Cleartrip1 *0 *1/);
    // 4 lost with the reason Competitor, 3 recorded: 1 saved before the company was asked
    expect(rows[3].textContent).toMatch(/Company not recorded1 *0 *1/);
    expect(rows[4].textContent).toMatch(/Total4 *1 *5/);
  });

  it("says so when nothing was lost to a competitor", async () => {
    render(<CompetitorStatsTable token="t" lostRows={[]} postponedRows={[]} />);
    expect(await screen.findByText(/No enquiry in this period/)).toBeInTheDocument();
    expect(getCompetitorsForLostEnquiries).not.toHaveBeenCalled();
  });
});
