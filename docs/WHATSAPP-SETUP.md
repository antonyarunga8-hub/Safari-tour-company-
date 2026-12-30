# WhatsApp setup

There are two separate ways to use WhatsApp here.

| | A. Links and manual records | B. Business Platform |
|---|---|---|
| State | Works | Built, **not connected and never tested with Meta** |
| Sending | Staff open WhatsApp, send the message themselves, then press "I sent this" | From the portal |
| Receiving | Staff press "The customer wrote this" | Messages arrive by themselves |
| Needs | A phone with WhatsApp | A Meta business account, a registered number, four settings |

The portal shows which one is active. In mode A it never claims that a message was delivered.

## Connect the Business Platform (owner)

1. At Meta for Developers create a business app and add WhatsApp. Read Meta's notes first: a number used in the ordinary app may have to be moved. Meta may charge for some messages.
2. Create a system user with a permanent token that has the WhatsApp messaging and management permissions.
3. On your own computer, copy `functions/.env.example` to `functions/.env.safari-tour-701eb` and fill in:

   | Setting | Where to find it |
   |---|---|
   | `WHATSAPP_ACCESS_TOKEN` | The system user's token |
   | `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp, API setup |
   | `WHATSAPP_APP_SECRET` | App settings, Basic |
   | `WHATSAPP_VERIFY_TOKEN` | Any long random text you make up |

   Never paste these into chat, source files or screenshots.
4. Deploy the functions. The output prints the address of `whatsappWebhook`.
5. In Meta, set that address as the webhook, use the same verify token, and subscribe to `messages`.

## Templates approved by Meta

Outside 24 hours after the customer's last message, Meta accepts only its approved templates.

1. In Meta's WhatsApp Manager create the template with the **same words** as in the portal. Meta numbers the gaps: the first word in brackets becomes `{{1}}`, the next new one `{{2}}`. A word used twice keeps its number.
2. In the portal, WhatsApp care, Templates: add the name and language it has at Meta.
3. When Meta has approved it, a manager presses **Meta approved these words**. Changing the text removes both approvals.

Staff then use **Send a template approved by Meta**. Meta may charge for it, and marketing templates need the customer's agreement.

## Prove it works

1. Send a message to the business number from your own phone. It must appear under WhatsApp care.
2. Reply with **Send now**. It must arrive on your phone, and its status must change to delivered.
3. Check that the Automation page shows a recent success.

4. Wait 24 hours, then send an approved template.

Until all of this works, treat it as not connected.

## What the webhook does

- Accepts only calls signed with the app secret. Without settings it answers 503.
- Uses Meta's message id as the record id, so a repeated call changes nothing.
- Finds the customer by phone number. A new number becomes a new customer and lead.
- Moves a message only forward: a late "sent" cannot replace "read" or hide a failure. Reports that arrive before our own record wait for it.

## When sending goes wrong

| Shown as | Meaning | What happens |
|---|---|---|
| Will be tried again | Meta was busy and did not send it | Up to four more attempts, one an hour, and never after the 24 hours are over |
| Not delivered | Meta refused it, or reported a failure later | The conversation returns to "Waiting for us", and sales gets a task |
| Not clear | The connection broke, so the customer may have it | **Never repeated by the system.** Look in WhatsApp, then press Try again if needed |

A double click or a lost connection sends a message once. Each send is in the activity log without the phone number.

Not built: showing pictures and voice messages in the portal (staff see that one arrived), and reading customers' opt-outs from Meta.
