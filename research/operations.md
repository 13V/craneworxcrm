# How a crane hire company with operators runs day to day (Australia)

Research for the Craneworx demo CRM. Researched 13 Dec 2026. **[Inferred]** marks my own conclusions, not something a source states. All $ figures are AUD.

## 1. Quoting and pricing

**Wet hire vs dry hire**
- Wet hire means crane plus operator, and the hire company's labour does the work. Dry hire means machine only, with the customer supplying the operator. Dry hourly rates are far lower: an 11–20t AT/RT is about $26/hr dry vs $165–173/hr wet. https://www.felix.net/project-news/crane-hire-rates-in-australia-a-comprehensive-guide
- Craneworx is almost entirely wet hire. **[Inferred]** The demo should default to wet hire.

**Indicative hourly wet rates** (national averages, 2022 snapshot; no Adelaide rate card is published online)

| Class | $/hr wet |
|---|---|
| Franna 0–15t | ~185 |
| Franna 16–20t | ~259 (iSeekplant: 20t $215–225) |
| Franna 21–25t | ~195 (iSeekplant: 25t $200–230) |
| AT/RT 21–30t | 201–296 |
| AT/RT 41–50t | ~270 |
| AT/RT 51–60t | ~270–283 |
| AT/RT 71–80t | ~366–369 |
| AT/RT 91–100t | ~409–415 |
| City crane | ~195 |
| Truck/HIAB | ~120 |

- Sources: https://www.felix.net/project-news/crane-hire-rates-in-australia-a-comprehensive-guide and https://www.iseekplant.com.au/blog/crane-hire-rates-guide
- Labour on top of the crane rate: operator $70–100/hr and certified rigger $70–90/hr (iSeekplant).
- **[Inferred]** For demo seed data, a 20t Franna at about $220–240/hr and a 25t at about $240–260/hr wet in 2026 Adelaide, with a dogman at about $90–110/hr, look plausible. Have Craneworx confirm these.

**Minimum hire**
- Typically 4 hours (half day) or 8 hours (full day). iSeekplant: https://www.iseekplant.com.au/blog/crane-hire-rates-guide
- Universal Cranes: 2-hour minimum for cranes up to 50t, 4 hours above 50t. https://www.universalcranes.com/wp-content/uploads/2023/08/2020-UC-Sunshine-Coast-Wet-Hire-Terms-Conditions.pdf
- Qube: 4 hours for equipment and labour in ordinary hours. At night or on weekends, 4 hours for equipment and 8 for labour. https://qube.com.au/wp-content/uploads/2024/12/Qube-Heavy-Lift-Terms-and-Conditions-of-Wet-Hire-December-2024.pdf

**Travel**
- Hire is normally charged depot to depot, so travel time to and from the Wingfield yard is billable. If another hirer takes over a crane already on site, they pay travel back to the depot (Universal, both 2020 and 2025 terms).
- Larger cranes instead carry a lump-sum mobilisation/demobilisation charge (Felix table; Qube cl. 2). Qube's charge allows 1 hour for loading and unloading, and delays beyond that are extra.

**After hours**
- Normal hours are about 7:00–15:00 or 15:30, Monday to Friday. Work outside that, and on weekends and public holidays, attracts extra charges, with a 4-hour minimum for operator call-outs, weekends and public holidays. https://universalcranes.com/wp-content/uploads/2025/06/terms-and-conditions-2025-bris-gc-centralqld-roma.pdf
- **[Inferred]** Loadings usually mirror the Award's penalty structure (see section 4): about ×1.5 for early or late weekday and Saturday morning work, ×2 for Sunday, ×2.5 for public holidays. Craneworx should confirm its own multipliers.

**Standby**
- The customer pays a standby rate when the crane is idle through the customer's fault, such as misdirection or the site not being ready.
- Weather and ground stoppages are not credited. The terms say there is "no reduction" for lost time caused by ground conditions or poor access. (Universal 2020 cl. 4, 5, 8, 10)

**Cancellation**
- Qube: free cancellation with written notice at least 24 hours before ordinary-hours work, or 48 hours before night or weekend work. A later cancellation is charged the full minimum. (Qube cl. 5)

**Permits, escorts and rigging gear**
- Permits, traffic control, escorts and pilot vehicles, road closures and tolls are the customer's cost unless the quote says otherwise. Special rigging is charged separately. (Qube cl. 6.5; Universal cl. 11)
- SA pilot and escort triggers: at night in metro Adelaide, a load over 3.1–4.0m wide or 22–30m long needs two pilots. Over 4.0m wide or 30m long, it needs two pilots plus police escorts. https://www.sa.gov.au/__data/assets/pdf_file/0004/16177/Escorting-Guidelines-for-oversize-and-overmass-vehicles-and-loads-in-South-Australia.pdf
- Franna and AT cranes travel under NHVR SA Class 1 crane exemption notices. https://www.nhvr.gov.au/node/4702

**Quote terms**
- Quotes are valid about 14 days, subject to availability. Payment is 30 days from invoice, or the 30th of the month following.
- Interest is charged on overdue accounts. Disputes must be raised within 7 days, and the customer is responsible for ground bearing and access. (Universal, Qube)
- CICA does not appear to publish a standard set of hire terms that operators adopt. None of the terms reviewed cite CICA; each company writes its own. **[Inferred]** The demo should store the company's own T&Cs as an attachment on every quote.

## 2. Booking and allocation

**Inputs to capture at booking** (these drive which crane class is sent)
- Load weight and dimensions, lift radius and height, and site address and access
- Ground conditions, overhead powerlines and slope
- Date, time and duration
- For pick-and-carry work, the travel path and any slope, because both reduce Franna capacity
- **[Inferred]** Collect these on a booking form.

The hirer must:
- tell the supplier what is being lifted and where
- prepare the site
- get approvals, such as a road occupancy licence or powerline clearance
- hold a SWMS on site

Source: https://www.safework.nsw.gov.au/resource-library/construction/tower-cranes/roles-and-responsibilities-when-hiring-or-using-a-mobile-crane

Pick-and-carry limits that affect crane choice: articulation and side slope reduce rated capacity, the set-up limit is about 1% (0.6°) gradient, and the load is carried low at walking pace with tag lines. https://www.safework.nsw.gov.au/safety-alerts/safety-alerts/using-mobile-cranes-in-pick-and-carry-operations

**Site visits**
- For larger, complex or tight-access lifts, a site assessment visit and lift plan are made before confirming. **[Inferred]** It is common practice, but the terms reviewed put lift studies on the customer (Universal cl. 31; Qube cl. 9).

**Allocating a job**
- Each job is a bundle: crane, licensed operator, dogman or rigger, and sometimes a support truck or work platform.
- Generic scheduling tools cannot treat crane, operator and riggers as one schedulable unit. https://www.rapidworks.com/blog/why-crane-rental-companies-lose-money-between-the-quote-and-invoice

**Licence matching** (SafeWork SA high risk work classes)
- Cranes: CN (non-slewing, over 3t, which covers the Franna), C2 (slewing up to 20t), C6 (up to 60t), C1 (up to 100t), C0 (over 100t)
- Dogging and rigging: DG dogging, then RB, RI and RA rigging
- Source: https://safework.sa.gov.au/licence-and-registration/apply-renew/high-risk-work-licences/hrw-classes
- Work platforms over 11m need a WP licence. **[Inferred, standard HRW class; not checked on this page]**

**Dispatch board**
- Before software, firms ran "magnetic whiteboards, Excel sheets, diaries" and phoned around depots to find a free crane.
- After: a drag-and-drop board shows every crane, truck and crew member on one screen, and jobs move to another time slot with a drag.
- Source: Wide Bay Crane Hire, https://www.cranesandlifting.com.au/point-click-lift-a-nerve-centre-for-crane-hire-companies/
- Assignar's allocation checks availability, inductions and tickets, and each operator's distance from site, and can book a single shift or a full week. https://assignar.com/articles/crane-operations-software/

**Recurring work**
- Builders and contractors often book standing weekly jobs or multi-day shutdowns. **[Inferred]** The demo should support repeat bookings.

## 3. On the day

**Operator**
- Completes the daily pre-start inspection checklist and the crane logbook.
- Plans the lift with the crew, inspects the ground, and may refuse an unsafe lift. (SafeWork NSW roles page)

**Paperwork kept in the crane**
- Plant registration and insurance certificate of currency
- Annual independent inspection, plus yearly NDE once the crane is 5 years old
- CICA CraneSafe "green sticker" report
- 10-year (mechanical) and 25-year (structural) major inspections
- Lifting gear and hook certificates
- Source: https://sa.cfmeu.org/wp-content/uploads/2024/12/guidance-note-cranes-with-border-1.pdf

**Job ticket**
- Electronic tickets on the operator's phone carry lift plans, safety documents, site maps and GPS directions. (Wide Bay article)

**Docket**
- A Crane and Labour Hire Docket records hours worked and is signed by the customer's representative. It is the basis for charging (Qube cl. 6.2).
- Fields: time left yard, on site, off site and back at yard; breaks; crane and labour hours; PO or work order number; extras; signature.
- With software, the customer signs on screen and the signed docket attaches to the invoice. https://www.cranesandlifting.com.au/paperless-paves-the-way-for-visual-dispatch/

**Variations**
- Overruns, such as a late concrete pour adding 2 hours, and scope changes, such as adding a second crane for 4 hours, must be recorded in the field or they never reach the invoice. (RapidWorks)
- Photos and site notes help settle disputes. **[Inferred]**

## 4. After the job

**Invoicing**
- The invoice is built from the signed docket, which in turn reflects the quote: hourly rate × max(hours, minimum), travel, loadings, labour, extras and permits.
- Customers often need the PO number on the invoice. Some firms invoice weekly (Universal cl. 6b).
- **[Inferred]** The demo should calculate the invoice automatically from the docket and push it to Xero or MYOB.

**Accounts**
- Terms are commonly 30 days EOM. Overdue accounts are charged interest (5% per month in one set of terms, RBA cash rate + 5% p.a. in another).
- Queries must be raised within 7 days. Building and construction security of payment law applies. (Universal; Qube cl. 6.6)

**Payroll** (Mobile Crane Hiring Award MA000032, https://awards.fairwork.gov.au/MA000032.html)
- Ordinary hours: 38 per week, Monday to Friday, between 6am and 6pm.
- Overtime: 150% for the first 2 hours, then 200%. Saturday after 12pm and all of Sunday are 200%; public holidays 250%.
- Call-back: 4-hour minimum. Shiftwork: 115%. Casual loading: 25%.
- Allowances:
  - Industry allowance: $63.79/week
  - Fares and travel: $22.41/day
  - Meal: $19.74 for overtime past 1.5 hours
  - Car: $1.00/km
  - Accommodation: at least $102.92 per night
  - Multi-crane lift: $4.74–18.79/day
- Levels MCE1–7 are tied to crane size and rigging tickets. 2024 rates ran from $28.72 to $34.18/hr; a Franna operator and a basic rigger sit in the same band. https://cg.cfmeu.org/wp-content/uploads/2024/11/2024-1_Wage_Sheet_Mobile_Crane_Hiring_Award_2020-1July2024-publish_version.pdf
- **[Inferred]** Many firms pay above award or under an enterprise agreement.

**Job costing**
- Compare billed hours against paid hours, fuel and running costs per crane, and track utilisation.
- Firms want utilisation reports and payroll prep from the same data (Wide Bay article).

## 5. Common pain points

- **Paper dockets.** They go missing, and staff "drove across Melbourne" to collect signed dockets. Desks were buried in manila folders of dockets. (Visual Dispatch article)
- **Re-keying.** Data is typed in at quote, then dispatch, then invoice, then payroll. "Dockets / tickets go missing, invoices go out late, and cash flow tightens." (Assignar)
- **Unbilled time.** Overruns, standby and extras end up on paper and never get invoiced. One vendor claims $80–100k a year is recovered through better time capture (vendor claim). https://www.cranesandlifting.com.au/the-silent-profit-killer-in-crane-hire/
- **Payroll drag.** One person spent "all of Monday and Tuesday on payroll" chasing timecards and signatures. (same source)
- **Phone tag.** Whiteboards, diaries and calls to check whether a crane is free; boards get rewritten every time the weather changes. (Wide Bay)
- **Expired credentials.** Lapsed operator HRW tickets, site inductions, crane rego, annual inspection or CraneSafe sticker stop work on site. (Assignar; Fleet Cost & Care)
- **Complex billing rules.** Minimums, loadings, travel and mobilisation are easy to get wrong, and errors quietly cut margin. (Assignar)
- **Double bookings and last-minute changes.** No shared view across cranes and crews. **[Inferred from the whiteboard and phone-around accounts; no source quantifies double bookings]**
- **Patchy mobile coverage.** Remote sites need offline capture. (Fleet Cost & Care)

## Demo features these findings point to [Inferred]

1. Quote builder that uses a rate card and adds minimums, travel and loadings automatically
2. Booking form with load, radius, site and access fields
3. Drag-and-drop board of cranes and crew, with licence-class matching and expiry warnings
4. Operator phone view: pre-start checklist, job ticket, e-docket with times, photos and customer signature, and variations
5. One-click invoice from the docket, carrying the PO number
6. Timesheet export with Award overtime and allowances
7. Compliance register for crane inspections and operator tickets
