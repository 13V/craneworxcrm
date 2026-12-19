# Craneworx demo: compliance the software should track (Australia / SA)

Researched 13 Dec 2026. Public sources only. Items marked **[inferred]** come from general knowledge or industry practice and were not confirmed on an official page. This is not legal advice.

## 1. People: licences and tickets

**High risk work (HRW) licence classes (SafeWork SA)**: https://safework.sa.gov.au/licence-and-registration/apply-renew/high-risk-work-licences/hrw-classes
- Slewing mobile cranes: **C2** (up to 20 t), **C6** (up to 60 t), **C1** (up to 100 t), **C0** (over 100 t). A higher class covers the lower ones.
- **CN**: non-slewing mobile crane over 3 t. This covers Franna pick-and-carry cranes **[inferred: Franna = non-slewing]**.
- **CV**: vehicle loading crane, 10 metre-tonnes and above (crane trucks).
- **DG** dogging. **RB/RI/RA** basic, intermediate and advanced rigging. Each rigging level needs the one below it, and RB needs DG.
- **WP**: boom-type EWP with a boom of 11 m or more. **LF**: forklift.
- **Licence scope is changing.** The 2024 model WHS crane-licence amendment (published Dec 2025) says slewing licences no longer cover CV cranes, CN cranes over 3 t or reach stackers. It also adds a dogging VET course as a prerequisite for CN and all slewing classes. https://www.safeworkaustralia.gov.au/sites/default/files/2025-12/explanatory_statement-model_whs_regulations_crane_licences_amendment_2024.pdf. The changes apply in a state only once that state adopts them. **I could not confirm whether SA has adopted them, or from when.** The software should therefore record each class separately and not assume C-class covers CN.

**Licence validity and renewal**: https://safework.sa.gov.au/licence-and-registration/apply-renew/high-risk-work-licences/renewing-a-HRW-licence
- A licence lasts **5 years** from the original issue date. Adding a class does not reset the date.
- Renewal opens only in the **30 days before expiry**, and SafeWork SA emails a reminder in that window.
- A licence can be renewed up to 12 months after expiry, but the holder is unlicensed until then. After 12 months they must be reassessed.
- A new photo is needed every 10 years.
- A Notice of Satisfactory Assessment (the pass notice after training) is valid for only 60 days (hrw-classes page above).
- The employer must keep **written evidence of each worker's HRW licence** (reg 85, kept up to 1 year after the work, per the SafeWork SA tool). Workers must **carry the licence on site** (reg 94) and hold the right class for the job (reg 81). Source: SafeWork SA Crane Safety Self-Assessment Tool, https://safework.sa.gov.au/__data/assets/pdf_file/0013/1224103/Crane-Safety-Self-Assessment-Tool.pdf

**Other tickets to track**
- **White Card** (general construction induction) for any construction site **[inferred, WHS Regs Part 6.5]**.
- **Traffic management (SA DIT):** new national roles started 1 Feb 2024:
  - Traffic Controller (TC 1-3)
  - Traffic Management Implementer (TMI 1-3)
  - Traffic Management Designer (TMD 1-3)

  Holders of the old SA workzone traffic management (WZTM) card have until **1 Feb 2027** to transition. https://www.dit.sa.gov.au/__data/assets/pdf_file/0007/1376494/DIT-QuickGuide-SATemporaryTrafficManagementQualification-1.pdf
- **Driver licence class.** Franna AT-type cranes (2-axle, about 20 t) need **HR** **[inferred]**. Crane trucks need MR, HR or HC depending on GVM. Track the licence expiry date.
- **First aid** certificate (typically renewed every 3 years, with CPR yearly) **[inferred, industry norm]**.
- **Site and client inductions**, which expire per site or client (e.g. 12 months) **[inferred]**.
- **Ticket field list for the app:** class, number, issuer, issue date, expiry date, photo of front and back, verified-by and verified date.

## 2. Plant: registration, inspection, roadworthiness

**WHS registration in SA**: https://www.safework.sa.gov.au/licence-and-registration/apply-renew/plant-registrations
- **Mobile cranes rated over 10 t** need both **design registration** and **item registration**.
- For vehicle loading cranes (crane trucks), the design registration covers the truck and boom combination, and item registration needs a competent person's declaration.
- Item registration lasts up to **5 years** and must be renewed (fee $458). Design registration does not expire (fee $159).
- Registration changes must be notified to the regulator in writing **within 14 days**. Source: Model Code of Practice, Managing the risks of plant: https://www.safeworkaustralia.gov.au/system/files/documents/1705/mcop-managing-risks-of-plant-in-the-workplace-v3.pdf
- Design registration and item registration documents must be available for inspection (regs 262 and 275, SafeWork SA tool above).

**Inspection regime**: Safe Work Australia, Guide to inspecting and maintaining cranes, https://www.safeworkaustralia.gov.au/system/files/documents/1703/guide-to-inspecting-and-maintaining-cranes.pdf
- **Pre-operational (daily pre-start) check** by a competent person, recorded in the **logbook**.
- **Routine inspections** (weekly, monthly or quarterly), covering:
  - functions, limiting devices, brakes, ropes and sheaves, tyres and leaks
  - **LMI/RCI verified by a test lift with a certified test weight**
  - a written report afterwards
- **Annual inspection**: required at least yearly where the manufacturer's schedule isn't practicable (reg 213). It is a deeper check of structure, wear, corrosion, cracking and indicating devices.
- **Major inspection (reg 235)**:
  - mandatory for registered mobile cranes
  - due at the end of design life or, if that isn't practicable, **every 10 years** from first commissioning or registration
  - done or supervised by a registered professional engineer or another competent person
  - a major inspection does **not** reset the 10-year clock
- **Union expectations on SA sites** (CFMEU SA guidance, union not regulator): https://sa.cfmeu.org/wp-content/uploads/2024/12/guidance-note-cranes-with-border-1.pdf
  - a copy of the registration, the annual inspection cover sheet and the **CraneSafe** report kept in the cab
  - non-destructive testing (NDT, crack testing) yearly once the crane is over 5 years old
  - 10-year mechanical and 25-year structural major inspections
  - a weekly logbook copied to the office
  - also kept: the operator manual, the insurance certificate of currency and the lifting gear, wire rope and hook block certificates
- **CraneSafe** (CICA): a voluntary, NATA-accredited, periodic third-party inspection known as the "green sticker". Many principal contractors expect it. https://www.cica.com.au/crane-safe-results
- **Load chart** and operator manual kept in the cab. RCI calibration and test-lift records **[inferred, AS 2550.1/.5 practice]**.
- **Lifting gear**: slings, shackles and chains need periodic inspection and tagging, typically every 3 months **[inferred, AS 4991 / AS 1666 practice]**.

**Heavy vehicle side (NHVR / SA DIT)**
- Mobile cranes are **Class 1 special purpose vehicles**. Road access is under NHVR notices, or under an access permit outside the notice network.
- The **SA Class 1 2-axle articulated-steering (pick-and-carry) crane notice, up to 28 t**, runs 6 Feb 2026 to 5 Feb 2031. Its conditions:
  - maximum width 3.1 m, length 12.5 m, height 4.3 m
  - 14 t per axle
  - **80 km/h**
  - no Adelaide metro travel **7-9am and 4-6pm on weekdays**
  - pilot vehicles in the Adelaide Hills in some cases
  - **enrolment in the Telematics Monitoring Application (TMA)**

  https://www.nhvr.gov.au/node/4702. There is a separate SA notice for 6- to 9-axle cranes: https://www.nhvr.gov.au/node/4704
- **Fatigue:** heavy vehicle fatigue rules apply to trucks over 12 t GVM, including a truck with a machine or implement attached, so **crane trucks (CV) over 12 t are fatigue-regulated**. https://www.nhvr.gov.au/fatigue. Self-propelled cranes are probably excluded as "machines" under the Heavy Vehicle National Law **[inferred, verify]**. Operator fatigue still has to be managed under WHS law.
- To track per crane: rego expiry, NHVR notice or permit number and expiry, TMA enrolment, the gazetted network map version.

**Insurance**
- Public liability certificate of currency. The City of Adelaide requires **at least $20 m**, naming the Council (see section 3).
- Plant insurance, and workers compensation through ReturnToWorkSA **[inferred]**.

## 3. Job paperwork

- **Lift plans.** AS 2550.1 and CICA guidance scale the plan to risk. CICA's four levels: https://cranesandlifting.com.au/enhancing-crane-risk-management-with-lift-planning/
  1. HRWL: operator judgement, no written plan
  2. Simple: no load sharing or complex rigging
  3. Detailed: multiple cranes or complex rigging
  4. Engineered: professional engineer plus third-party review

  Plan contents: load weight, % of rated capacity, boom length and radius, pick-up and set-down points, rigging, and ground bearing.

  The Qld Mobile Crane Code of Practice 2024 is the closest best-practice reference; SA has no crane code of its own. It expects documented lifting procedures for **all** lifts, and detailed site-specific ones for tilt-up, multi-crane, man-box, bridge-beam and 50 t+ lifts. It also expects **geotechnical certification of ground bearing** for heavy lifts, and says the operator should not do their own dogging. https://worksafe.qld.gov.au/__data/assets/pdf_file/0018/130950/mobile-crane-code-of-practice-2024.pdf
- **SWMS.** A SWMS is required for high risk construction work. Crane jobs usually trigger it through:
  - "**an area with movement of powered mobile plant**"
  - work beside a road or traffic corridor
  - work near energised electrical lines
  - falls over 2 m

  **SA lowered the height trigger from 3 m to 2 m on 1 July 2026.** A generic SWMS is not acceptable, it must be made site-specific, and it must be given to the principal contractor. https://safework.sa.gov.au/industry/construction/safe-work-method-statements and https://safework.sa.gov.au/news-and-alerts/news/news/2025/lowering-height-threshold-will-raise-safety-standards
- **JSA / Take 5 / pre-start risk assessment** for every crane task (reg 203, SafeWork SA tool). The site-specific Take 5 format is industry practice **[inferred]**.
- **City of Adelaide City Works Permit** (Guide #5 covers mobile cranes, crane trucks and EWPs) https://www.cityofadelaide.com.au/business/permits-licences/city-works/:
  - apply **5 business days** ahead, or **4-6 weeks** ahead if the crane will impede traffic, because of 21-day public consultation
  - needs a traffic management plan or site plan and a $20 m public liability certificate
  - affected neighbours must be notified 24 to 48 hours before
  - other councils have their own road-works or road-occupancy permits (e.g. Port Adelaide Enfield)
- **Airspace:** a crane within **15 km of Adelaide Airport** (which includes the CBD) needs an airport crane assessment at least 1 week ahead. Within **5 km of Parafield** it needs 48 hours' notice. https://safework.sa.gov.au/industry/construction/operating-cranes-in-protected-air-space
- **Powerlines** (Electricity (General) Regulations 2012 and AS 2550.1) https://www.sa.gov.au/topics/energy-and-environment/using-electricity-and-gas-safely/powerline-safety/working-safely-near-overhead-powerlines:
  - for lines up to 132 kV on poles: 6.4 m clearance with no spotter, or 3.0 m with a spotter
  - shorter, risk-assessed distances need a spotter for the whole job and notice to SA Power Networks
  - lifting over high-voltage lines needs SA Power Networks' written permission
- **Guidance to reference:**
  - Safe Work Australia Model Code of Practice: Managing the risks of plant
  - Safe Work Australia cranes page: https://www.safeworkaustralia.gov.au/safety-topic/hazards/cranes/managing-risks
  - CICA lift planning tools: https://cica.com.au/lift-planning-tools

## 4. Record-keeping (what and how long)

| Record | How long kept | Source |
|---|---|---|
| Tests, inspections, maintenance, alterations of registered plant (reg 237) | For as long as the plant is used or until control passes; passes to the buyer | Model Code of Practice, plant (link above) |
| HRW licence evidence (reg 85) | Up to 1 year after the work | SafeWork SA tool |
| Induction and training records | **5 years from the last entry** (SafeWork SA advice) | https://www.safework.sa.gov.au/resources/simple-steps-to-safety/keeping-records |
| SWMS | For the duration of the work; **2 years** if a notifiable incident occurs | SafeWork SA SWMS page; https://www.safeworkaustralia.gov.au/duties-tool/construction/duties-information/incident-reporting |
| Notifiable incident records | **At least 5 years** (WHS Act s38) | **[inferred, statute not fetched]** |
| Logbook, daily pre-starts, major inspection reports | Life of the crane, kept with it; records must be signed and dated | SWA crane inspection guide |

**Implied features for the demo [inferred]:**
- an expiry dashboard covering tickets, rego, plant registration, annual inspection, CraneSafe, 10-year major inspection, NHVR permits and insurance
- a block on allocating an operator or crane to a job when any item has lapsed
- a per-job document pack: SWMS, lift plan, Take 5, permits, airspace check, powerline check
- a digital logbook and pre-start that cannot be edited after submission and keeps its history
