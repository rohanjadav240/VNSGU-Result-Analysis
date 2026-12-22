# TASK
Add "Upload university result PDF" to the Result Analyzer. Read the PDF in the browser with pdf.js (pdfjs-dist) and convert it into the same student records that the Excel upload produces, so every page, chart and download works with both inputs. Never send the PDF to a server.

I have attached `parse_reference.py` (Python, pdfplumber). It already reads this layout correctly. Port its logic to TypeScript, and use it to compare your output. Put a sample PDF in the project folder for testing, add *.pdf to .gitignore.

# THE IDEA
This PDF is a fixed layout with no real table. Do NOT split plain text by spaces: empty cells would shift every mark into the wrong column. Read each word with its x and y position, then:
page -> student blocks -> labelled rows -> columns by x position -> right-hand panel -> validate.

# PDF FACTS
- Layout: VNSGU result, page 1296 x 841.68 pt, landscape. Text-based, no OCR needed.
- Coordinates below have x from the left and y ("top") from the top of the page.
- pdf.js differs: y starts at the bottom and marks the text baseline (top ≈ pageHeight - transform[5] - height). One text item may hold several words or half a word, so build words first (split on spaces, merge touching pieces, gap under 1.5 pt). Calibrate the tolerances on real output.
- The last page is the university summary, not students.

# STEP 1: FIND STUDENT BLOCKS
A block starts where a 4-digit seat number is at x≈60 and a numeric SP ID is at x≈132 on the same line.
It ends at the next such line, or at a repeated column header (a word "MJ1-" at x<110).

# STEP 2: HEADER LINE OF THE BLOCK
seat x≈60 | SP ID x≈132 | gender x 200-215 | name x 270-530 | batch x 600-640 | "SPEC :DATA SCIENCE..." x 860-1100 | exam type (WHOLE/PART) x>1100
- A long name can wrap to a second line. Join it (x 270-530, above the EXT row).
- SPEC present = Data Science group. SPEC absent = General group. Do not decide the group from the page number; the groups are mixed.

# STEP 3: MARK ROWS
Rows are labelled at x≈60: EXT, INT, TOTAL, GL GP CR, PASS YR.
For words with 100<x<770: column = floor((x - 103) / 44.15)
0 MJ1 TH, 1 MJ1 PR, 2 MJ1, 3 MJ2 TH, 4 MJ2 PR, 5 MJ2, 6 MJ3 TH, 7 MJ3 PR, 8 MJ3, 9 MN1 TH, 10 MN1 PR, 11 MN1, 12 MN2, 13 SEC, 14 EXAM TOTAL
The GL row holds grade, grade point, credit under columns 2,5,8,11,12,13. A failed subject can show a grade but no credit.

# STEP 4: RIGHT-HAND PANEL
Status column, x 1110-1175, measured from the EXT row top:
+2 CGPA (blank "- /"), +11 Result, +20 Ordinance, +29 SGPA
Result is PASS, FAIL, ABSENT or FORM WITHDRAWN (store as WITHDRAWN).
Measure from the EXT row, not the seat line, or wrapped names break it.
Semester history, x>1175, one line each: "semester - seat number - value", for example "1 - 9211 - 4.73".
Value is SGPA or F-n. There can be 6 lines, missing semesters, or a seat with no value.

# SPECIAL VALUES
- AB absent, ZR zero, NE (seen on withdrawn students). Keep as text, never 0.
- (13) in brackets = carried over from an earlier attempt. Remove brackets and flag it.
- 18* = subject external raised to 18 by grace. It is higher than TH + PR.
- 11+ 7 = 11 marks plus 7 grace. The pass check uses 18; the exam total uses 11.
- Underlined = failed mark. Underlines are not in the text layer, so do not depend on them.

# PASS AND SGPA RULES (for validation only)
- Subject pass: external >= 18 AND internal >= 18 (SEC: 9 and 9).
- Percent from external + internal: 96+ = 10, 86+ = 9, 76+ = 8, 66+ = 7, 56+ = 6, 46+ = 5, 36+ = 4. Failed subject = 0.
- Credits: MJ1, MJ2, MJ3, MN1, MN2 = 4 each, SEC = 2. SGPA = sum(grade point x credit) / 22, 2 decimals.
- Any failed subject: result shows F-n (n = failed subjects).
Always display the values printed in the PDF. Calculations only raise warnings.

# VALIDATION (show a report after upload)
1. External = TH + PR, and subject total = external + internal (allow grace).
2. Exam external = sum of the six subject externals (allow grace).
3. Recalculated SGPA = printed SGPA.
4. Semester 5 history = this seat number and SGPA.
5. No duplicate seat numbers; counts match the summary page.
List each mismatch with seat and page. Never silently fix or drop a record. If the layout is not recognised, say so instead of showing partial results.

# EXPECTED RESULT FOR MY TEST PDF
302 records from pages 1-44: 280 PASS, 17 FAIL, 1 ABSENT, 4 WITHDRAWN. Data Science 161, General 141. Male 163, Female 139.
Known differences in the source (warn, keep printed values): seats 8212 and 8213 show MN1 total and exam external 3 higher than their parts.
Do not hard-code any of these numbers.

# ORDER OF WORK
Write the parser as a separate module with unit tests. Test one page first and show me a parsed record beside the PDF. Only then run all pages and connect it to the website.
