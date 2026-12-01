import Link from "next/link";
import Message from "./components/Message";

export default function NotFound() {
  return (
    <Message title="Page not found" text="The event or ticket you are looking for does not exist or has been removed.">
      <Link href="/" className="btn-primary">
        Back to events
      </Link>
    </Message>
  );
}
