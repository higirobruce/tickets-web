"use client";
import Link from "next/link";
import Message from "./components/Message";

export default function Error({ error, reset }) {
  return (
    <Message title="Something went wrong" text={error?.message || "Please try again."}>
      <button type="button" onClick={reset} className="btn-primary">
        Try again
      </button>
      <Link href="/" className="btn-ghost">
        Back to events
      </Link>
    </Message>
  );
}
