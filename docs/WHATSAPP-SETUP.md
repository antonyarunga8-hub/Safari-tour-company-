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

## Prove it works

1. Send a message to the business number from your own phone. It must appear under WhatsApp care.
2. Reply with **Send now**. It must arrive on your phone, and its status must change to delivered.
3. Check that the Automation page shows a recent success.

Until all three work, treat it as not connected.

## What the webhook does

- Accepts only calls signed with the app secret. Without settings it answers 503.
- Uses Meta's message id as the record id, so a repeated call changes nothing.
- Finds the customer by phone number. A new number becomes a new customer and lead.
- Meta allows free text only within 24 hours of the customer's last message. The portal refuses later sends and explains why. Meta-approved template messages are not built.
