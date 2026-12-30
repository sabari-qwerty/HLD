/** The books named in SOURCES.md. Bookey summaries are not citable, so they are not listed. */
export interface Book {
  code: string
  title: string
  authors: string
  url?: string
}

export const coreBooks: Book[] = [
  { code: 'DDIA', title: 'Designing Data-Intensive Applications', authors: 'Martin Kleppmann' },
  { code: 'UDS', title: 'Understanding Distributed Systems, 2nd ed.', authors: 'Roberto Vitillo' },
  { code: 'SDI1', title: 'System Design Interview, Vol. 1', authors: 'Alex Xu' },
  { code: 'SDI2', title: 'System Design Interview, Vol. 2', authors: 'Alex Xu & Sahn Lam' },
  { code: 'FoSA', title: 'Fundamentals of Software Architecture', authors: 'Mark Richards & Neal Ford' },
]

export const supplementaryBooks: Book[] = [
  { code: 'SRE', title: 'Site Reliability Engineering', authors: 'Beyer et al., 2016', url: 'https://sre.google/sre-book/table-of-contents/' },
  { code: 'SREW', title: 'The Site Reliability Workbook', authors: 'Beyer et al., 2018', url: 'https://sre.google/workbook/table-of-contents/' },
  { code: 'BSRS', title: 'Building Secure & Reliable Systems', authors: 'Adkins et al., 2020' },
  { code: 'BM', title: 'Building Microservices, 2nd ed.', authors: 'Sam Newman, 2021' },
  { code: 'APISEC', title: 'API Security in Action', authors: 'Neil Madden, 2020' },
]

export const bookCount = coreBooks.length + supplementaryBooks.length
