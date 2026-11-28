"use client";

import { useSyncExternalStore } from "react";

function getGreetingForHour(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const emptySubscribe = () => () => {};

export function LocalGreeting({ memberName }: { memberName: string }) {
  const greeting = useSyncExternalStore(
    emptySubscribe,
    () => getGreetingForHour(new Date().getHours()),
    () => "Hello"
  );

  return (
    <h1 className="text-2xl font-bold tracking-tight text-white">
      {greeting}, {memberName}
    </h1>
  );
}
