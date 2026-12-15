"use client";

import { useEffect, useState } from "react";
import Icon from "@leafygreen-ui/icon";
import { Body } from "@leafygreen-ui/typography";
import UserMenu from "./UserMenu";
import styles from "./HeaderActions.module.css";

// Browser-facing URL of the standalone BIAN Data Model Explorer. Resolved at
// runtime from /api/config (BIAN_MODEL_URL in environment/*.yaml) so the same
// image works in staging and prod. Falls back to the deployed staging explorer
// for local dev, since this repo's docker-compose does not run the explorer.
const DEFAULT_BIAN_MODEL_URL =
  "https://leafy-bank-bian-model.industrysolutions.staging.corp.mongodb.com";

/**
 * Top-right actions cluster shared across the app: a link out to the BIAN Data
 * Model Explorer (with this demo's lens) and the switch-user panel.
 */
export default function HeaderActions() {
  const [bianModelUrl, setBianModelUrl] = useState(DEFAULT_BIAN_MODEL_URL);

  useEffect(() => {
    fetch("/api/config")
      .then((res) => (res.ok ? res.json() : null))
      .then((config) => {
        if (config?.bianModelUrl) setBianModelUrl(config.bianModelUrl);
      })
      .catch(() => {});
  }, []);

  return (
    <div className={styles.actions}>
      <a
        href={`${bianModelUrl}/bian-data-model?demo=document-intelligence`}
        target="_blank"
        rel="noopener noreferrer"
        className={styles.bianModelLink}
        title="Explore the BIAN-aligned data model"
      >
        <Icon glyph="Visibility" size="small" />
        <Body weight="medium">View Data Model</Body>
      </a>
      <UserMenu />
    </div>
  );
}
