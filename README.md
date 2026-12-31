# Spendwise

[Open Spendwise](https://krishna1479.github.io/monthly-expenses/)

A personal salary and expense tracker for GitHub Pages. It runs in the browser with no build step or external services. All amounts are in Indian rupees.

## Start tracking

1. Select **Set up budget** and enter your monthly take-home salary and starting month. Saving replaces the sample data.
2. Choose **Income → Add income** for other sources such as a rent contribution. Enter the amount and choose a single payment or a schedule. Scheduled income counts toward each applicable month, even before the payment date.
3. Select **Add expense → House rent** to enter the full rent. It defaults to monthly. If someone contributes, record their share under Income and keep the full rent here. If you already entered rent as a recurring Housing bill, edit its category instead of adding another bill.
4. Go to **Recurring → Add bill** for EMIs, subscriptions, mobile recharges and insurance. Enter the full cost and the first due date. Choose the interval in months. For a loan, enter the amount per installment, choose **EMI duration** (including **Custom months**) and set the first due date. A three-month term starting on 5 January produces three payments on 5 January, 5 February and 5 March. A quarterly frequency instead produces one payment every three months.
5. Use **Add expense** for purchases. Select an entry to edit or delete it. Use the month arrows or select the month name to browse your history.
6. Select a bill in **Recurring**. Use the previous and next dates to find the installment you paid. Check **Payment date** and choose **Mark paid**. Do not add a second expense for that bill. You can also mark the first installment paid when creating a schedule.

To remove a mistaken bill, open **Bill details → Delete**. The date option removes only that installment and its payment record. Other due dates and the loan end date stay unchanged. **Entire schedule** deletes all past and future installments. For a one-time purchase, open it in **Expenses** and select **Delete**. Use **Undo** within 10 seconds before making another change.

**Left to spend** equals the month's salary plus other income, minus one-time expenses, payments made in that month and unpaid bills due that month. The Paid and Reserved totals show these separately. An early or late payment moves that installment to its actual payment month, without moving the remaining schedule. Older paid records without an exact payment date use their due date until you edit them. There is no carryover. For example, a ₹900 recharge every three months beginning in January counts as ₹900 in January and April, and ₹0 in February and March. A due date on the 31st moves to the last day of shorter months.

**Salary** changes take effect in the chosen month and continue until the next change. Editing a recurring schedule affects all its occurrences. To change an amount without revising history, end the old schedule and add a new one.

## Chitti

Add a separate plan for each group in **Chitti → Add chitti**. Enter the standard monthly amount before discounts, number of months, member count and first due date. The group pool assumes one standard installment per member. The payment schedule uses the number of months independently.

- Choose **Monthly installments** for a regular chitti. **Log payment** records the discounted installment, separate fees and the date paid. Use **View all months** to enter earlier payments or correct an installment. A recorded payment replaces the standard reserve for that installment. Removing the payment reinstates the reserve.
- Choose **Flexible / bulk payments** to pay in any amounts on any dates. For an existing chitti, use **Edit → Payment mode**. Switching to flexible keeps all recorded payments and removes the monthly reserves. Use **Add payment** for each transfer, including multiple transfers on the same day. **Payment history** lets you edit or delete one transfer. Each payment and its fees count once on the date paid. Months with no transfers have no deduction.
- For a flexible plan, **Actual total payable** is the agreed total after discounts, excluding extra fees. Leave it blank to estimate the target from the standard installment × months. Contributions reduce the remaining balance. Use **Finish payments** only when the organizer confirms that the amount paid settles the plan. This sets the agreed total to the contributions paid so far.
- **Record payout** adds the net payout to Other income on the date received. Keep logging contributions after an early payout. Avoid entering these payments or payouts a second time as bills or income. If your payout was already reduced by fees, do not record those fees again.
- **Installment savings** compares payments including extra fees with the standard amount for the installments recorded. Flexible plans show savings against the full standard total only after reaching the target. The final gain or loss appears once all payments and the payout are entered. It equals net payout minus total contributions and extra fees. The percentage uses the total paid as the denominator.
- **Compare with an annual rate** discounts the recorded cash flows to the first transaction date, using the effective annual rate you enter and a 365-day year. A positive difference means the chitti came out ahead of that rate. This comparison excludes unrecorded costs, tax and default risk.

## Loans

Choose **Loans → Add loan** for a gold, agricultural or other loan with annual interest. Start with the outstanding principal, annual percentage rate and next interest due date. The tracker reserves only the next interest amount in its due month. The estimate is one year of simple interest on the starting or renewed principal. Enter the lender’s quote to account for actual days, subsidies, different rates or bank adjustments.

Use **Pay / renew** to record an action you took with your lender.

- **Pay interest & renew** records actual interest, optional principal repayment and fees. Check the next due date, rate and optional lender quote. The suggested date advances one year.
- **Add interest to principal** records a renewal where the lender adds unpaid interest to the balance. Verify the amount added after any cash interest payment. Only the cash portion and fees count as spending.
- **Partial payment** keeps the current due date and reduces the interest reserve by interest paid. Paying down principal reduces the outstanding balance immediately and affects the next annual estimate at renewal.
- **Close loan** records the remaining principal, final interest and fees, then ends the schedule.

Enter transactions in date order. Use **History** to correct or delete a record. Cash payments appear in Expenses automatically. Avoid adding a duplicate bill or expense. Spendwise does not send money, contact a lender or renew loans.

## Storage and backups

The site uses localStorage. Records are local to a particular browser profile and web origin. The code does not send financial data to a server. There is no login, cloud sync or encryption. Anyone with access to this browser profile, and scripts running on the same origin, may be able to read entries. Other GitHub Pages projects on the same hostname share that origin. Use a trusted device and origin.

Use **Settings → Export backup** regularly, especially before moving from a local file to GitHub Pages or changing devices. Save the JSON file privately. Never upload backups to the public repository. **Restore backup** replaces existing entries after confirmation. Clearing site data or closing a private session can remove your entries.

## GitHub Pages

This repository publishes the root of the `gh-pages` branch. Changes to `main` alone do not update the live site. After testing and committing a release on `main`, run `git push origin main:gh-pages` to publish. Check the Pages deployment in the **Actions** tab.

For local development, run `python3 -m http.server 8080 --bind 127.0.0.1` here and open `http://127.0.0.1:8080/`. Run calculation tests with `node --test budget.test.js`.

DM Sans and Lucide icons are bundled with their licenses in the assets folder.
