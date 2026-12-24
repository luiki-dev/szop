# Connectivity (NET)

How the app behaves when the connection is lost. Part of the [functional requirements](functional-requirements.md), which explain how requirements and their criteria are written and show the status of every requirement.

## NET-1

🎯 [MVP] · 🚧 In progress (6 of 8) · ✅ Criteria finalized

When the connection is lost, the app clearly shows an offline state and blocks changes rather than silently losing them. This applies to guests and registered users alike.

| ID | Criterion | Status |
|---|---|---|
| NET-1.1 | While the connection is lost (the browser says so, or neither a request nor a check of the server after it got an answer), an amber banner at the top, over open windows too, says there is no connection. It goes by itself when the connection is back. | 🚧 [PH-22](../roadmap.md#ph-22-offline-state) |
| NET-1.2 | While offline, controls that change data are disabled, and the banner is the visible reason. Moving between screens, looking and typing stay possible, and typed text can be saved when the connection is back. | 🚧 [PH-22](../roadmap.md#ph-22-offline-state) |
| NET-1.3 | A change is never queued to be sent later: it is saved, or the app shows it was not. | ✅ [PH-16d](../roadmap.md#ph-16d-resilient-changes) |
| NET-1.4 | A request that gets no answer within about 10 seconds, as on a weak connection, is given up, and the app shows the change was not saved. | ✅ [PH-16d](../roadmap.md#ph-16d-resilient-changes) |
| NET-1.5 | After a failed change, the app reloads the data from the server, so a change the server did apply shows as saved. | ✅ [PH-16d](../roadmap.md#ph-16d-resilient-changes) |
| NET-1.6 | A create sent twice, for example after a lost answer, creates one record. | ✅ [PH-16d](../roadmap.md#ph-16d-resilient-changes) |
| NET-1.7 | After a failed change, nothing is sent again until the person makes the change again; a form that waits for its answer (create, delete) keeps what was entered. | ✅ [PH-16d](../roadmap.md#ph-16d-resilient-changes) · reworded in [PH-46](../roadmap.md#ph-46-list-items-polish) |
| NET-1.8 | While a change is being saved, the screen cannot be left from within the app, except for a list's sort setting, whose failure shows on any screen. | ✅ [PH-16d](../roadmap.md#ph-16d-resilient-changes) · the exception in [PH-22](../roadmap.md#ph-22-offline-state) |
