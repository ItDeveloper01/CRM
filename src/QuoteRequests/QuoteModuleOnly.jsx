// Release V9 · Quote requests (2027-01-01): shows a screen of the quote feature only while it is switched on.
import { useGetSessionUser } from "../SessionContext";
import { useQuoteModule } from "./quoteModule";

export default function QuoteModuleOnly({ children, fallback }) {
  const { user } = useGetSessionUser();
  const { isOn, isLoading } = useQuoteModule(user?.token);
  if (isLoading) return <p className="p-6 text-sm text-gray-500">Loading...</p>;
  return isOn ? children : fallback || <p className="p-6 text-center text-gray-600">Quote requests are not available yet.</p>;
}
