"use client";

import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutlineOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Link from "@mui/material/Link";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import Alerta from "@/components/Alerta";
import DonateButton from "@/components/DonateButton";
import { useMe } from "@/lib/api";
import { useI18n } from "@/lib/i18n/client";
import { isDonationOutcome } from "@/lib/types";

export default function HomePage() {
  const { t } = useI18n();
  const { data: me, error: loadError } = useMe();
  const searchParams = useSearchParams();
  const error = searchParams.get("error") ?? undefined;
  const donation = searchParams.get("donation") ?? undefined;
  // Without the scopes, donors would not know what they are authorizing
  if (!me) {
    return loadError ? <Alert severity="error">{t.alerts.errors.unexpected}</Alert> : null;
  }

  // Widened for lookups by arbitrary scope strings; the dictionaries still enforce every key
  const scopeLabels: Record<string, string> = t.scopes;
  const donor = me.donor ?? undefined;
  const revokeUrl = me.clientId
    ? `https://github.com/settings/connections/applications/${me.clientId}`
    : "https://github.com/settings/applications";

  return (
    <Box
      sx={{
        maxWidth: 1100,
        mx: "auto",
        display: "grid",
        gridTemplateColumns: { xs: "1fr", md: "1.2fr 0.8fr" },
        alignItems: "center",
        gap: { xs: 4, md: 6 },
        minHeight: { md: "calc(100dvh - 96px)" },
      }}
    >
      <Stack spacing={4}>
        <Alerta
          key={error ?? donation ?? "none"}
          donor={donor}
          error={error}
          outcome={isDonationOutcome(donation) ? donation : undefined}
        />

        <Stack spacing={2}>
          <Typography
            variant="overline"
            color="primary"
            sx={{ fontWeight: 700, letterSpacing: 1.5 }}
          >
            {t.app.name}
          </Typography>
          <Typography variant="h3" component="h1" sx={{ fontSize: { xs: "2rem", md: "3rem" } }}>
            {t.home.title}
          </Typography>
          <Typography variant="h6" component="p" color="text.secondary" sx={{ fontWeight: 400 }}>
            {t.app.description}
          </Typography>
        </Stack>

        {/* Donors can always donate again: the new token replaces the stored one */}
        <Stack spacing={1.5} sx={{ alignItems: "flex-start" }}>
          <DonateButton isDonor={Boolean(donor)} />
          {donor && (
            <Typography variant="body2" color="text.secondary">
              {t.home.updateHint(donor.login)}
            </Typography>
          )}
        </Stack>

        <Card>
          <CardContent>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1 }}>
              <LockOutlinedIcon color="primary" fontSize="small" />
              <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
                {t.home.accessTitle}
              </Typography>
            </Stack>
            <List dense disablePadding>
              {me.scopes.map((scope) => (
                <ListItem key={scope} disableGutters>
                  <ListItemIcon sx={{ minWidth: 32 }}>
                    <CheckCircleOutlineIcon color="success" fontSize="small" />
                  </ListItemIcon>
                  <ListItemText
                    primary={scopeLabels[scope] ?? scope}
                    secondary={<code>{scope}</code>}
                  />
                </ListItem>
              ))}
            </List>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              {t.home.revokeNote}{" "}
              <Link href={revokeUrl} target="_blank" rel="noopener noreferrer">
                {t.home.revokeLink}
              </Link>
              .
            </Typography>
          </CardContent>
        </Card>
      </Stack>

      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          order: { xs: -1, md: 0 },
        }}
      >
        <Box sx={{ width: { xs: 160, sm: 220, md: "100%" }, maxWidth: 380 }}>
          <Image
            src="/images/ghpet.png"
            alt={t.home.imageAlt}
            width={612}
            height={684}
            priority
            style={{ width: "100%", height: "auto" }}
          />
        </Box>
      </Box>
    </Box>
  );
}
