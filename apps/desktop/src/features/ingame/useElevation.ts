// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { useEffect, useState } from "react"
import { call } from "@/lib/backend/shared"

/** The process token stays the same until Starfolio exits. Fail closed if the check fails. */
export function useElevation() {
  const [elevated, setElevated] = useState(false)
  useEffect(() => {
    void call("ingame_elevated")
      .then(value => setElevated(value === true))
      .catch(() => setElevated(false))
  }, [])
  return elevated
}
