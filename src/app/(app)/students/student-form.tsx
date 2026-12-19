"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { createStudentAction, updateStudentAction } from "@/app/actions/students";
import { formatDateInput } from "@/lib/utils";
import { UserRound, Users, GraduationCap, MapPin, Wallet, ImagePlus, X, type LucideIcon } from "lucide-react";

type Standard = { id: string; name: string };
type FeeStructureLookup = {
  standardId: string;
  academicYear: string;
  totalAmount: number;
  /** Total minus tuition — what an RTE student pays from this structure. */
  rteAmount: number;
};
type LocationVillage = { id: string; name: string; busFee: number };
export type BusOption = { id: string; vehicleNumber: string; driverNames: string[] };
type LocationTaluka = { id: string; name: string; villages: LocationVillage[] };
type LocationDistrict = { id: string; name: string; talukas: LocationTaluka[] };

type StudentValues = {
  id?: string;
  admissionNo?: string;
  name?: string;
  fatherName?: string | null;
  motherName?: string | null;
  gender?: string | null;
  dob?: Date | string | null;
  birthPlace?: string | null;
  aadharNumber?: string | null;
  penId?: string | null;
  apaarId?: string | null;
  phone?: string | null;
  address?: string | null;
  village?: string | null;
  taluka?: string | null;
  district?: string | null;
  motherTongue?: string | null;
  religion?: string | null;
  caste?: string | null;
  subCaste?: string | null;
  medium?: string | null;
  board?: string | null;
  photoUrl?: string | null;
  schoolBus?: boolean;
  assignedBusId?: string | null;
  rte?: boolean;
  standardId?: string;
  academicYear?: string;
  admissionDate?: Date | string | null;
  status?: string;
  discount?: number;
  customFee?: number | null;
};

function SectionTitle({ icon: Icon, title }: { icon: LucideIcon; title: string }) {
  return (
    <div className="mb-4 flex items-center gap-2 first:mt-0 [&:not(:first-child)]:mt-8">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="h-4 w-4" />
      </div>
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <div className="h-px flex-1 bg-border" />
    </div>
  );
}

export function StudentForm({
  standards,
  feeStructures,
  districts,
  buses,
  defaultAcademicYear,
  today,
  student,
}: {
  standards: Standard[];
  feeStructures: FeeStructureLookup[];
  districts: LocationDistrict[];
  /** Every bus added under Buses, with the drivers assigned to it in Live Tracking. */
  buses: BusOption[];
  defaultAcademicYear: string;
  today: string;
  student?: StudentValues;
}) {
  const isEdit = Boolean(student?.id);
  const [state, formAction, pending] = useActionState(
    isEdit ? updateStudentAction : createStudentAction,
    undefined
  );

  // Controlled so a failed submit (e.g. duplicate register number) keeps what
  // was typed instead of React's auto form-reset wiping it back to blank.
  const [values, setValues] = useState({
    admissionNo: student?.admissionNo || "",
    name: student?.name || "",
    dob: formatDateInput(student?.dob),
    birthPlace: student?.birthPlace || "",
    aadharNumber: student?.aadharNumber || "",
    gender: student?.gender || "",
    penId: student?.penId || "",
    apaarId: student?.apaarId || "",
    fatherName: student?.fatherName || "",
    motherName: student?.motherName || "",
    phone: student?.phone || "",
    motherTongue: student?.motherTongue || "",
    religion: student?.religion || "",
    caste: student?.caste || "",
    subCaste: student?.subCaste || "",
    medium: student?.medium || "",
    board: student?.board || "",
    address: student?.address || "",
    admissionDate: student?.admissionDate ? formatDateInput(student.admissionDate) : today,
    status: student?.status || "ACTIVE",
  });
  function updateValue<K extends keyof typeof values>(key: K, value: (typeof values)[K]) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  const [standardId, setStandardId] = useState(student?.standardId || "");
  const [academicYear, setAcademicYear] = useState(student?.academicYear || defaultAcademicYear);
  const [discount, setDiscount] = useState(String(student?.discount ?? 0));
  const [schoolFees, setSchoolFees] = useState(
    student?.customFee != null ? String(student.customFee) : ""
  );
  const feesTouched = useRef(isEdit);

  // Editing a student and switching their standard should pull in that
  // standard's fee structure, same as it does when the standard is first
  // picked on a new admission — so re-arm the auto-fill instead of leaving
  // the old standard's (possibly custom) fee in place.
  function handleStandardChange(id: string) {
    setStandardId(id);
    feesTouched.current = false;
  }

  const [districtName, setDistrictName] = useState(student?.district || "");
  const [talukaName, setTalukaName] = useState(student?.taluka || "");
  const [villageName, setVillageName] = useState(student?.village || "");
  const [schoolBus, setSchoolBus] = useState(student?.schoolBus ? "true" : "false");
  // Kept in state so switching School Bus No → Yes again doesn't lose the pick.
  const [assignedBusId, setAssignedBusId] = useState(
    student?.assignedBusId && buses.some((b) => b.id === student.assignedBusId) ? student.assignedBusId : ""
  );
  const [rte, setRte] = useState(student?.rte ? "true" : "false");

  // RTE waives tuition, so toggling it (including on an existing student's edit)
  // re-arms the School Fees auto-fill, same as switching standard.
  function handleRteChange(value: string) {
    setRte(value);
    feesTouched.current = false;
  }

  const [photoUrl, setPhotoUrl] = useState(student?.photoUrl || "");
  const [photoError, setPhotoError] = useState("");
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Downscales to a passport-photo-sized JPEG data URL client-side, so the base64 string
  // saved on the student record (there's no file storage in this app) stays small regardless
  // of how large the source photo is.
  function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError("");

    if (!file.type.startsWith("image/")) {
      setPhotoError("Please choose an image file");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setPhotoUrl(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function clearPhoto() {
    setPhotoUrl("");
    setPhotoError("");
    if (photoInputRef.current) photoInputRef.current.value = "";
  }

  const selectedDistrict = districts.find((d) => d.name === districtName);
  const talukaOptions = selectedDistrict?.talukas || [];
  const selectedTaluka = talukaOptions.find((t) => t.name === talukaName);
  const villageOptions = selectedTaluka?.villages || [];
  const selectedVillage = villageOptions.find((v) => v.name === villageName);
  const busFee = schoolBus === "true" ? selectedVillage?.busFee || 0 : 0;

  function handleDistrictChange(name: string) {
    setDistrictName(name);
    setTalukaName("");
    setVillageName("");
  }
  function handleTalukaChange(name: string) {
    setTalukaName(name);
    setVillageName("");
  }

  const selectedFeeStructure = useMemo(
    () => feeStructures.find((f) => f.standardId === standardId && f.academicYear === academicYear),
    [feeStructures, standardId, academicYear]
  );
  const autoFee =
    (rte === "true" ? selectedFeeStructure?.rteAmount : selectedFeeStructure?.totalAmount) ?? 0;
  const tuitionWaived = selectedFeeStructure
    ? selectedFeeStructure.totalAmount - selectedFeeStructure.rteAmount
    : 0;

  useEffect(() => {
    if (!feesTouched.current) {
      setSchoolFees(autoFee ? String(autoFee) : "");
    }
  }, [autoFee]);

  const totalFees = Math.max(0, (Number(schoolFees) || 0) - (Number(discount) || 0)) + busFee;

  return (
    <Card>
      <CardContent>
        <form action={formAction}>
          {isEdit && <input type="hidden" name="id" value={student!.id} />}

          <SectionTitle icon={UserRound} title="Student Information" />

          <div className="mb-4 flex items-center gap-4">
            <div className="flex h-28 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-border bg-muted/40">
              {photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoUrl} alt="Student" className="h-full w-full object-cover" />
              ) : (
                <ImagePlus className="h-6 w-6 text-muted-foreground" />
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="photoInput">Photo (Passport Size)</Label>
              <input type="hidden" name="photoUrl" value={photoUrl} />
              <div className="flex items-center gap-2">
                <input
                  ref={photoInputRef}
                  id="photoInput"
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary hover:file:bg-primary/20"
                />
                {photoUrl && (
                  <Button type="button" variant="ghost" size="sm" onClick={clearPhoto}>
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
              {photoError && <p className="text-xs text-destructive">{photoError}</p>}
              <p className="text-xs text-muted-foreground">Shown on the printed Admission Form.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="admissionNo">Register Number *</Label>
              <Input
                id="admissionNo"
                name="admissionNo"
                required
                aria-invalid={state?.field === "admissionNo"}
                value={values.admissionNo}
                onChange={(e) => updateValue("admissionNo", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="name">Full Name *</Label>
              <Input
                id="name"
                name="name"
                required
                value={values.name}
                onChange={(e) => updateValue("name", e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dob">Date of Birth</Label>
              <Input
                id="dob"
                name="dob"
                type="date"
                value={values.dob}
                onChange={(e) => updateValue("dob", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="birthPlace">Birth Place</Label>
              <Input
                id="birthPlace"
                name="birthPlace"
                value={values.birthPlace}
                onChange={(e) => updateValue("birthPlace", e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="aadharNumber">Aadhar Card Number *</Label>
              <Input
                id="aadharNumber"
                name="aadharNumber"
                required
                pattern="\d{12}"
                maxLength={12}
                title="Enter a 12 digit Aadhar Card Number"
                aria-invalid={state?.field === "aadharNumber"}
                value={values.aadharNumber}
                onChange={(e) => updateValue("aadharNumber", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gender">Gender</Label>
              <NativeSelect
                id="gender"
                name="gender"
                value={values.gender}
                onChange={(e) => updateValue("gender", e.target.value)}
              >
                <option value="">Select</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </NativeSelect>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="penId">PEN ID</Label>
              <Input
                id="penId"
                name="penId"
                value={values.penId}
                onChange={(e) => updateValue("penId", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="apaarId">APAAR ID</Label>
              <Input
                id="apaarId"
                name="apaarId"
                value={values.apaarId}
                onChange={(e) => updateValue("apaarId", e.target.value)}
              />
            </div>
          </div>

          <SectionTitle icon={Users} title="Family Details" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="fatherName">Father&apos;s Name</Label>
              <Input
                id="fatherName"
                name="fatherName"
                value={values.fatherName}
                onChange={(e) => updateValue("fatherName", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="motherName">Mother&apos;s Name</Label>
              <Input
                id="motherName"
                name="motherName"
                value={values.motherName}
                onChange={(e) => updateValue("motherName", e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="phone">Mobile Number</Label>
              <Input
                id="phone"
                name="phone"
                value={values.phone}
                onChange={(e) => updateValue("phone", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="motherTongue">Mother Tongue</Label>
              <Input
                id="motherTongue"
                name="motherTongue"
                value={values.motherTongue}
                onChange={(e) => updateValue("motherTongue", e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="religion">Religion</Label>
              <Input
                id="religion"
                name="religion"
                value={values.religion}
                onChange={(e) => updateValue("religion", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="caste">Caste</Label>
              <Input
                id="caste"
                name="caste"
                value={values.caste}
                onChange={(e) => updateValue("caste", e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="subCaste">Sub Caste</Label>
              <Input
                id="subCaste"
                name="subCaste"
                value={values.subCaste}
                onChange={(e) => updateValue("subCaste", e.target.value)}
              />
            </div>
          </div>

          <SectionTitle icon={GraduationCap} title="Academic Details" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="standardId">Standard *</Label>
              <NativeSelect
                id="standardId"
                name="standardId"
                required
                value={standardId}
                onChange={(e) => handleStandardChange(e.target.value)}
              >
                <option value="">Select Standard</option>
                {standards.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="academicYear">Academic Year *</Label>
              <Input
                id="academicYear"
                name="academicYear"
                required
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="medium">Medium</Label>
              <Input
                id="medium"
                name="medium"
                value={values.medium}
                onChange={(e) => updateValue("medium", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="board">Board</Label>
              <NativeSelect
                id="board"
                name="board"
                value={values.board}
                onChange={(e) => updateValue("board", e.target.value)}
              >
                <option value="">Select Board</option>
                <option value="CBSE">CBSE</option>
                <option value="Maharashtra State Board">Maharashtra State Board</option>
              </NativeSelect>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="schoolBus">School Bus</Label>
              <NativeSelect id="schoolBus" name="schoolBus" value={schoolBus} onChange={(e) => setSchoolBus(e.target.value)}>
                <option value="false">No</option>
                <option value="true">Yes</option>
              </NativeSelect>
              {schoolBus === "true" && (
                <p className="text-xs text-muted-foreground">
                  {selectedVillage
                    ? `Bus fee for ${selectedVillage.name}: ₹${selectedVillage.busFee}`
                    : "Select a village below to apply its bus fee"}
                </p>
              )}
            </div>
            {schoolBus === "true" && (
              <div className="space-y-1.5">
                <Label htmlFor="assignedBusId">Select Bus *</Label>
                <NativeSelect
                  id="assignedBusId"
                  name="assignedBusId"
                  required
                  value={assignedBusId}
                  onChange={(e) => setAssignedBusId(e.target.value)}
                  aria-invalid={state?.field === "assignedBusId" || undefined}
                >
                  <option value="">Select bus</option>
                  {buses.map((bus) => (
                    <option key={bus.id} value={bus.id}>
                      {bus.vehicleNumber}
                      {bus.driverNames.length ? ` — ${bus.driverNames.join(", ")}` : " — no driver assigned"}
                    </option>
                  ))}
                </NativeSelect>
                <p className="text-xs text-muted-foreground">
                  {buses.length
                    ? "The student app shows live tracking of this bus only."
                    : "No buses added yet. Add one under Buses first."}
                </p>
              </div>
            )}
            {isEdit && (
              <div className="space-y-1.5">
                <Label htmlFor="status">Status</Label>
                <NativeSelect
                  id="status"
                  name="status"
                  value={values.status}
                  onChange={(e) => updateValue("status", e.target.value)}
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </NativeSelect>
              </div>
            )}
          </div>

          <SectionTitle icon={MapPin} title="Address" />
          <div className="grid grid-cols-1 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="address">Address</Label>
              <Input
                id="address"
                name="address"
                value={values.address}
                onChange={(e) => updateValue("address", e.target.value)}
              />
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="district">District</Label>
              <NativeSelect
                id="district"
                name="district"
                value={districtName}
                onChange={(e) => handleDistrictChange(e.target.value)}
              >
                <option value="">Select District</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="taluka">Taluka</Label>
              <NativeSelect
                id="taluka"
                name="taluka"
                value={talukaName}
                onChange={(e) => handleTalukaChange(e.target.value)}
                disabled={!selectedDistrict}
              >
                <option value="">Select Taluka</option>
                {talukaOptions.map((t) => (
                  <option key={t.id} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="village">Village</Label>
              <NativeSelect
                id="village"
                name="village"
                value={villageName}
                onChange={(e) => setVillageName(e.target.value)}
                disabled={!selectedTaluka}
              >
                <option value="">Select Village</option>
                {villageOptions.map((v) => (
                  <option key={v.id} value={v.name}>
                    {v.name}
                  </option>
                ))}
              </NativeSelect>
              <input type="hidden" name="villageId" value={selectedVillage?.id || ""} />
            </div>
          </div>
          {districts.length === 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              No districts set up yet — add them under Settings → Village Setting.
            </p>
          )}

          <SectionTitle icon={Wallet} title="Fee Details" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="admissionDate">Date of Admission</Label>
              <Input
                id="admissionDate"
                name="admissionDate"
                type="date"
                value={values.admissionDate}
                onChange={(e) => updateValue("admissionDate", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rte">RTE (Right to Education)</Label>
              <NativeSelect id="rte" name="rte" value={rte} onChange={(e) => handleRteChange(e.target.value)}>
                <option value="false">No</option>
                <option value="true">Yes</option>
              </NativeSelect>
              {rte === "true" && (
                <p className="text-xs text-muted-foreground">
                  {tuitionWaived > 0
                    ? `Tuition fee of ₹${tuitionWaived} waived — only other fees (Online & Exam etc.) and bus fee apply`
                    : "Tuition fee waived — only other fees (Online & Exam etc.) and bus fee apply"}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="schoolFees">School Fees (₹)</Label>
              <Input
                id="schoolFees"
                name="customFee"
                type="number"
                step="0.01"
                min={0}
                value={schoolFees}
                placeholder="Auto-filled from fee structure"
                onChange={(e) => {
                  feesTouched.current = true;
                  setSchoolFees(e.target.value);
                }}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="discount">Discount (₹)</Label>
              <Input
                id="discount"
                name="discount"
                type="number"
                step="0.01"
                min={0}
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
              />
            </div>
            {busFee > 0 && (
              <div className="space-y-1.5">
                <Label htmlFor="busFeeDisplay">Bus Fee (₹)</Label>
                <Input id="busFeeDisplay" readOnly disabled value={busFee} />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="totalFees">Total Fees (₹) {busFee > 0 && "— incl. bus fee"}</Label>
              <Input id="totalFees" name="totalFees" readOnly disabled value={totalFees} />
            </div>
          </div>

          {state?.error && (
            <div className="mt-6 rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
              {state.error}
            </div>
          )}

          <Button type="submit" size="lg" className="mt-8 w-full" disabled={pending}>
            {pending ? "Saving..." : isEdit ? "Save Changes" : "Admit Student"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
