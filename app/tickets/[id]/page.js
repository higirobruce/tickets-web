"use client";
import { Suspense } from "react";
import { useParams } from "next/navigation";
import TicketView from "@/app/components/TicketView";


export default function TicketPage() {
  const params = useParams();
  return (
    <Suspense>
      <TicketView id={params.id} />
    </Suspense>
  );
}
