import { msg } from "./core";

/**
 * Sentences the server sends as they are (payment methods, why a payment failed), listed here so they
 * have French. The screens pass them through the translator; anything not listed shows as sent.
 */
export default [
  msg("TikMoney Merchant code"),
  msg("for all telecoms"),
  msg("for Lumitel subscribers"),
  msg("Test mode"),
  msg("Send {amount} to the TikMoney merchant code {code}."),
  msg("Keep the confirmation message: it shows the transaction ID."),
  msg("Enter your phone number and that transaction ID below."),
  msg("8-digit Lumicash number after +257"),
  msg("9-digit MTN number after +250, starting with 7"),
  msg("Test mode: no payment was taken"),
  msg("Lumicash could not check this number"),
  msg("Wallet not found or locked"),
  msg("Insufficient balance"),
  msg("Lumicash rejected the signature"),
  msg("Over the wallet's limit"),
  msg("Lumicash error"),
  msg("Removed account"),
  // Why an SMS did not go, and the reason kept when an agent rejects a payment without giving one.
  msg("SMS is not set up for this country"),
  msg("Pindo did not take the message"),
  msg("the phone did not take the message"),
  msg("SMS.to did not take the message"),
  msg("SMS is switched off for this country, so it was only written to the server log"),
  msg("The SMS could not be sent"),
  msg("no reason given"),
  msg("The payment could not be found in the merchant records"),
];
