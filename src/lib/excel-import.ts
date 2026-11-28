import * as XLSX from "xlsx";
import { normalizePhone } from "./phone";

export interface ValidImportRow {
  rowNumber: number;
  votingBooth: string;
  memberName: string;
  memberPhone: string;
  memberEmail: string | null;
  endUserName: string;
  endUserPhone: string;
}

export interface ProblemRow {
  rowNumber: number;
  severity: "error" | "warning";
  category: "invalid" | "duplicate" | "shared_number" | "member_count";
  issue: string;
  votingBooth: string;
  memberName: string;
  memberPhone: string;
  endUserName: string;
  endUserNumber: string;
}

export interface MemberCountWarning {
  votingBooth: string;
  memberName: string;
  memberPhone: string;
  recipientCount: number;
}

export interface ExcelImportPreview {
  summary: {
    totalDataRows: number;
    validRows: number;
    boothsCount: number;
    membersCount: number;
    recipientsCount: number;
    invalidRowsCount: number;
    duplicateRowsCount: number;
    sharedNumberWarningsCount: number;
    membersNotFiftyCount: number;
  };
  invalidRows: ProblemRow[];
  duplicateRows: ProblemRow[];
  sharedNumberWarnings: ProblemRow[];
  memberCountWarnings: MemberCountWarning[];
  problemRowsForDownload: ProblemRow[];
  validRows: ValidImportRow[];
  missingHeaders: string[];
}

const REQUIRED_HEADERS = [
  "voting_booth",
  "member_name",
  "member_phone",
  "end_user_name",
  "end_user_number",
] as const;

function normalizeHeader(header: unknown): string {
  return String(header ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return "";
    return Math.trunc(val) === val ? val.toFixed(0) : String(val);
  }
  return String(val).trim();
}

export function parseAndValidateExcel(buffer: Buffer): ExcelImportPreview {
  const workbook = XLSX.read(buffer, { type: "buffer", raw: true });
  const firstSheetName = workbook.SheetNames[0];

  if (!firstSheetName) {
    throw new Error("The uploaded workbook has no sheets.");
  }

  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: true,
    defval: "",
  });

  if (matrix.length === 0) {
    throw new Error("The uploaded sheet is empty.");
  }

  const rawHeaders = (matrix[0] ?? []).map(normalizeHeader);
  const headerIndex = new Map<string, number>();
  rawHeaders.forEach((h, idx) => {
    if (h && !headerIndex.has(h)) {
      headerIndex.set(h, idx);
    }
  });

  const missingHeaders = REQUIRED_HEADERS.filter((h) => !headerIndex.has(h));
  if (missingHeaders.length > 0) {
    return {
      summary: {
        totalDataRows: 0,
        validRows: 0,
        boothsCount: 0,
        membersCount: 0,
        recipientsCount: 0,
        invalidRowsCount: 0,
        duplicateRowsCount: 0,
        sharedNumberWarningsCount: 0,
        membersNotFiftyCount: 0,
      },
      invalidRows: [],
      duplicateRows: [],
      sharedNumberWarnings: [],
      memberCountWarnings: [],
      problemRowsForDownload: [],
      validRows: [],
      missingHeaders: [...missingHeaders],
    };
  }

  const idxBooth = headerIndex.get("voting_booth")!;
  const idxMemberName = headerIndex.get("member_name")!;
  const idxMemberPhone = headerIndex.get("member_phone")!;
  const idxMemberEmail = headerIndex.get("member_email");
  const idxEndUserName = headerIndex.get("end_user_name")!;
  const idxEndUserNum = headerIndex.get("end_user_number")!;

  const invalidRows: ProblemRow[] = [];
  const duplicateRows: ProblemRow[] = [];
  const validRows: ValidImportRow[] = [];

  const boothsSet = new Set<string>();
  const membersMap = new Map<
    string,
    {
      votingBooth: string;
      memberName: string;
      memberPhone: string;
      recipientCount: number;
    }
  >();
  const seenMemberRecipient = new Set<string>();
  const endUserToMembers = new Map<string, Set<string>>();

  let totalDataRows = 0;

  for (let i = 1; i < matrix.length; i++) {
    const row = matrix[i] ?? [];
    const rowNumber = i + 1;

    const votingBooth = cellToString(row[idxBooth]).replace(/\s+/g, " ");
    const memberName = cellToString(row[idxMemberName]).replace(/\s+/g, " ");
    const rawMemberPhone = cellToString(row[idxMemberPhone]);
    const rawMemberEmail =
      idxMemberEmail !== undefined ? cellToString(row[idxMemberEmail]).toLowerCase() : "";
    const endUserName = cellToString(row[idxEndUserName]).replace(/\s+/g, " ");
    const rawEndUserNum = cellToString(row[idxEndUserNum]);

    if (
      !votingBooth &&
      !memberName &&
      !rawMemberPhone &&
      !rawMemberEmail &&
      !endUserName &&
      !rawEndUserNum
    ) {
      continue;
    }

    totalDataRows++;

    const issues: string[] = [];
    if (!votingBooth) issues.push("Missing voting_booth");
    if (!memberName) issues.push("Missing member_name");
    if (!endUserName) issues.push("Missing end_user_name");
    if (rawMemberEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawMemberEmail)) {
      issues.push("member_email: Invalid email format");
    }

    const normMember = normalizePhone(rawMemberPhone);
    if (!normMember.valid) {
      issues.push(`member_phone: ${normMember.reason}`);
    }

    const normEndUser = normalizePhone(rawEndUserNum);
    if (!normEndUser.valid) {
      issues.push(`end_user_number: ${normEndUser.reason}`);
    }

    if (issues.length > 0 || !normMember.valid || !normEndUser.valid) {
      invalidRows.push({
        rowNumber,
        severity: "error",
        category: "invalid",
        issue: issues.join("; "),
        votingBooth,
        memberName,
        memberPhone: rawMemberPhone,
        endUserName,
        endUserNumber: rawEndUserNum,
      });
      continue;
    }

    const memberKey = `${votingBooth.toLowerCase()}::${normMember.phone}`;
    const recipientKey = `${memberKey}::${normEndUser.phone}`;

    if (seenMemberRecipient.has(recipientKey)) {
      duplicateRows.push({
        rowNumber,
        severity: "error",
        category: "duplicate",
        issue: "Duplicate end_user_number under the same member in this file",
        votingBooth,
        memberName,
        memberPhone: normMember.phone,
        endUserName,
        endUserNumber: normEndUser.phone,
      });
      continue;
    }

    seenMemberRecipient.add(recipientKey);
    boothsSet.add(votingBooth);

    const existingMember = membersMap.get(memberKey);
    if (existingMember) {
      existingMember.recipientCount += 1;
      existingMember.memberName = memberName;
    } else {
      membersMap.set(memberKey, {
        votingBooth,
        memberName,
        memberPhone: normMember.phone,
        recipientCount: 1,
      });
    }

    let owners = endUserToMembers.get(normEndUser.phone);
    if (!owners) {
      owners = new Set<string>();
      endUserToMembers.set(normEndUser.phone, owners);
    }
    owners.add(memberKey);

    validRows.push({
      rowNumber,
      votingBooth,
      memberName,
      memberPhone: normMember.phone,
      memberEmail: rawMemberEmail || null,
      endUserName,
      endUserPhone: normEndUser.phone,
    });
  }

  const sharedNumberWarnings: ProblemRow[] = [];
  for (const row of validRows) {
    const owners = endUserToMembers.get(row.endUserPhone);
    if (owners && owners.size > 1) {
      sharedNumberWarnings.push({
        rowNumber: row.rowNumber,
        severity: "warning",
        category: "shared_number",
        issue: `End user number appears under ${owners.size} different members`,
        votingBooth: row.votingBooth,
        memberName: row.memberName,
        memberPhone: row.memberPhone,
        endUserName: row.endUserName,
        endUserNumber: row.endUserPhone,
      });
    }
  }

  const memberCountWarnings: MemberCountWarning[] = [];
  for (const m of membersMap.values()) {
    if (m.recipientCount !== 50) {
      memberCountWarnings.push({
        votingBooth: m.votingBooth,
        memberName: m.memberName,
        memberPhone: m.memberPhone,
        recipientCount: m.recipientCount,
      });
    }
  }

  const memberCountProblemRows: ProblemRow[] = memberCountWarnings.map((w) => ({
    rowNumber: 0,
    severity: "warning",
    category: "member_count",
    issue: `Member has ${w.recipientCount} recipients in file (expected 50)`,
    votingBooth: w.votingBooth,
    memberName: w.memberName,
    memberPhone: w.memberPhone,
    endUserName: "",
    endUserNumber: "",
  }));

  return {
    summary: {
      totalDataRows,
      validRows: validRows.length,
      boothsCount: boothsSet.size,
      membersCount: membersMap.size,
      recipientsCount: validRows.length,
      invalidRowsCount: invalidRows.length,
      duplicateRowsCount: duplicateRows.length,
      sharedNumberWarningsCount: sharedNumberWarnings.length,
      membersNotFiftyCount: memberCountWarnings.length,
    },
    invalidRows,
    duplicateRows,
    sharedNumberWarnings,
    memberCountWarnings,
    problemRowsForDownload: [
      ...invalidRows,
      ...duplicateRows,
      ...sharedNumberWarnings,
      ...memberCountProblemRows,
    ],
    validRows,
    missingHeaders: [],
  };
}
