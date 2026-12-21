// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { ToastProvider } from "@heroui/react"
import { LogoWarmUp } from "@/components/brand/AnimatedLogo"
import { AboutPage } from "@/features/about/AboutPage"
import { WhatsNewDialog } from "@/features/about/WhatsNewDialog"
import { ArtifactsPage } from "@/features/artifacts/ArtifactsPage"
import { CharactersPage } from "@/features/characters/CharactersPage"
import { CollectionPage } from "@/features/collection/CollectionPage"
import { GearPage } from "@/features/gear/GearPage"
import { EquipDialog } from "@/features/ingame/EquipDialog"
import { IngameDialog } from "@/features/ingame/IngameDialog"
import { LauncherEvents } from "@/features/launcher/LauncherEvents"
import { MaterialsPage } from "@/features/materials/MaterialsPage"
import { ConfirmImport } from "@/features/overview/ConfirmImport"
import { OverviewPage } from "@/features/overview/OverviewPage"
import { PlannerPage } from "@/features/planner/PlannerPage"
import { IconPrefetch } from "@/features/settings/IconPrefetch"
import { SettingsPage } from "@/features/settings/SettingsPage"
import { AutoStartDialog } from "@/features/sync/AutoStartDialog"
import { ReceiverEvents } from "@/features/sync/ReceiverEvents"
import { SyncEvents } from "@/features/sync/SyncEvents"
import { VideoPage } from "@/features/video/VideoPage"
import { VideoSession } from "@/features/video/VideoSession"
import { WeaponsPage } from "@/features/weapons/WeaponsPage"
import { WelcomeGuide } from "@/features/welcome/WelcomeGuide"
import { WishEvents } from "@/features/wishes/WishEvents"
import { WishesPage } from "@/features/wishes/WishesPage"
import { receiver, WINDOWS } from "@/lib/platform"
import { useAppearanceStore } from "@/stores/appearanceStore"
import { useMiniStore } from "@/stores/miniStore"
import { AppShell } from "./AppShell"
import { MiniShell } from "./MiniShell"
import { RestartDialog } from "./RestartDialog"

export function App() {
  // Pages stay mounted once visited, so they start over when how numbers are written changes.
  const numbers = useAppearanceStore(s => s.numbers)
  const mini = useMiniStore(s => s.mini)
  const pages = {
    overview: <OverviewPage key={numbers} />,
    characters: <CharactersPage key={numbers} />,
    weapons: <WeaponsPage key={numbers} />,
    artifacts: <ArtifactsPage key={numbers} />,
    materials: <MaterialsPage key={numbers} />,
    collection: <CollectionPage key={numbers} />,
    wishes: <WishesPage key={numbers} />,
    gear: <GearPage key={numbers} />,
    planner: <PlannerPage key={numbers} />,
    video: <VideoPage />,
    settings: <SettingsPage />,
    about: <AboutPage />,
  }
  return (
    <>
      {mini ? <MiniShell pages={pages} /> : <AppShell pages={pages} />}
      <VideoSession />
      <ToastProvider placement="bottom end" width={360} gap={8} maxVisibleToasts={3} isExpanded />
      <RestartDialog />
      <ConfirmImport />
      {WINDOWS && <IngameDialog />}
      {WINDOWS && <EquipDialog />}
      {!receiver && <AutoStartDialog />}
      {!receiver && <WhatsNewDialog />}
      {!receiver && <WelcomeGuide />}
      {!receiver && <LauncherEvents />}
      <SyncEvents />
      {receiver ? <ReceiverEvents /> : <WishEvents />}
      <IconPrefetch />
      <LogoWarmUp />
    </>
  )
}
