/**
 * All user facing strings of the Device Config flow (banners, buttons, toasts, notes).
 * The repo has no i18n library yet; keeping the copy in one typed catalog makes a later move to one trivial.
 */
export const deviceConfigMessages = {
  banner: {
    upToDate: {
      title: "All synced up",
      description: "Your device configuration is in sync.",
    },
    unapplied: {
      title: "You have unapplied changes.",
      description: "Click Activate Config to apply them to the device.",
    },
    applying: {
      title: "Currently applying configuration...",
      description: "The device command is pending. Waiting for the device to report success or an error.",
      newerChanges: "You have newer saved changes that are not part of this activation.",
    },
    waiting: {
      title: "Waiting for the device to start applying",
      description: "Your activated configuration is ready. The device has not started applying it yet.",
      newerChanges: "Newer saved changes are not included yet. Click Activate Config again to replace the waiting configuration without restarting the timer.",
      triggering: "Immediate apply requested. Waiting for the device command to become pending...",
    },
    failed: {
      title: "Configuration activation failed",
      writePhase: "The configuration could not be written to the device management system. Nothing was activated.",
      devicePhase: "The device could not apply the configuration. The previous working configuration was restored.",
      devicePhaseUnconfirmed: "The device could not apply the configuration. Restoration of the previous configuration could not be confirmed.",
      unknownPhase: "The configuration could not be activated.",
      details: "Details",
      commandStatus: (status: string) => `Device command status: ${status}`,
      notRolledBack: "The previous configuration could not be confirmed as restored.",
      rollbackError: (error: string) => `Rollback error: ${error}`,
    },
    offline: "The device is offline. Changes will be applied once the device comes back online.",
    connectionProblem: "Connection problem, retrying...",
  },
  actions: {
    activate: "Activate Config",
    retry: "Retry",
    applyNow: "Apply now",
    waitingForCommand: "Waiting for device...",
    save: "Save",
    cancel: "Cancel",
    activateAnyway: "Activate anyway",
  },
  attention: {
    unappliedChangesIcon: "Unapplied changes",
    tabHasChanges: "Has unapplied changes",
  },
  unsavedEditsDialog: {
    title: "Unsaved edits",
    description: "You have edits that are not saved. They will not be activated. Save them first or continue?",
  },
  countdown: {
    label: (remaining: string) => `Next scheduled device check in about ${remaining}`,
    waiting: "Waiting for the device to check in. Applying has not started yet.",
    lessThanAMinute: "less than a minute",
    minutes: (minutes: number) => `${minutes} min`,
    hoursMinutes: (hours: number, minutes: number) => (minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`),
  },
  toast: {
    saved: "Saved. Click Activate Config to apply it to the device.",
    applied: "Configuration applied",
    activationStarted: "Configuration activated. Waiting for the device to start applying.",
    activationApplying: "The device has started applying the configuration.",
    activationReplaced: "Waiting configuration updated with your latest saved changes. The scheduled check time is unchanged.",
    applyNowFailed: (error: string) =>
      `The configuration is activated but the device could not be triggered: ${error}. It will be applied at the next scheduled poll.`,
    activateFailed: (error: string) => `Could not activate the configuration: ${error}`,
    activateConflictNothing: "There are no unapplied changes to activate.",
    activateConflictApplying: "The configuration is already being applied.",
    applyNowConflict: "There is no activated configuration waiting to be applied.",
    applyNowFailedRequest: (error: string) => `Could not trigger the device: ${error}`,
  },
  save: {
    failed: (error: string) => `Could not save the configuration: ${error}`,
  },
  load: {
    errorTitle: "Could not load the device configuration",
    loading: "Loading device configuration...",
  },
  changes: {
    removedRules: (count: number) => (count === 1 ? "1 rule removed (not applied yet)" : `${count} rules removed (not applied yet)`),
    removedInterface: (name: string) => `${name} was removed (not applied yet)`,
    currentOnDevice: (value: string) => `Currently on device: ${value}`,
    changedNotApplied: "Changed, not applied yet",
    unsavedEdit: "Unsaved edit",
  },
} as const;
