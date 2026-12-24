"use client";

import { useState } from "react";

import { getEmail } from "@/lib/profile";
import { cn } from "@/lib/utils";

type EmailRevealProps = {
  className?: string;
  /** Pass both to let a parent reveal the address too. */
  revealed?: boolean;
  onReveal?: () => void;
};

const focusLink = (link: HTMLAnchorElement | null) => link?.focus({ preventScroll: true });

/** Shows a button first, then the address as a mail link once it is clicked. */
const EmailReveal = ({ className, revealed, onReveal }: EmailRevealProps) => {
  const [clicked, setClicked] = useState(false);

  if (revealed ?? clicked) {
    const email = getEmail();
    return (
      <a ref={focusLink} href={`mailto:${email}`} className={className}>
        {email}
      </a>
    );
  }

  return (
    <button
      type="button"
      onClick={() => (onReveal ? onReveal() : setClicked(true))}
      className={cn("text-left", className)}
    >
      Show my email
    </button>
  );
};

export default EmailReveal;
