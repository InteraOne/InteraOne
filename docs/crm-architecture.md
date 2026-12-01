# CRM records

The CRM has three user-facing record types: Contacts, Organizations, and Deals.
Deals contain pipeline stages, value, activities, notes, and links to a contact
or organization. A contact's lifecycle stage reflects the outcome of linked
deals. The Deals API is `/api/v1/deals`; the former Leads API and conversion
workflow are removed.

Existing lead records use the same collection as deals and appear in the Deals
pipeline automatically. To remove the retired `recordType` and `leadStatus`
fields and their indexes from an existing database, run the migration from
`apps/gateway`:

```sh
pnpm migrate:crm-leads
pnpm migrate:crm-leads --apply
```

The first command reports affected counts without modifying data. The second
removes only the retired fields and indexes; record IDs, associations, stages,
and activity history stay intact.
