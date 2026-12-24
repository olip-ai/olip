# A different lawyer receives the preview

[Project overview](README.md) · Fictional review exercise

[Open the OLIP 1.0 sample](https://olip.ai/sdk/). Use the built-in fictional records. Leave the message alone and select **Change recipient**.

| Observation | Expected interpretation | Mistake to catch |
| --- | --- | --- |
| Original recipient | Form valid. Saved preview matches. | Assuming the person consented because the form is valid. |
| Recipient changed | Form valid. Saved preview no longer matches. Pause for a new decision. | Treating the original preview as permission for someone else. |
| Original restored | The comparison matches again. A real action still requires valid authorization. | Reporting delivery or a signature check. |

## Review notes

The [original fixture](protocol/examples/08-handoff-preview.json) and [local instructions](packages/QUICKSTART.md) let a second reviewer inspect the comparison. The example checks one aspect of OLIP 1.0. It does not test a live messaging system.

When reporting a difference, include the step, expected result and observed result. Use invented information only.
