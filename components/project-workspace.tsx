"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { MobileShell } from "@/components/mobile-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  apiConfirmBrief,
  apiGenerateProposal,
  apiGenerateQuickQuote,
  apiGenerateScenarios,
  apiGetProject,
  apiListStyles,
  apiParseChat,
  apiParseFloorplan,
  apiUploadProjectImage,
  type ProjectDetailResponse
} from "@/lib/client-api";
import {
  DEFAULT_LEAD_BRIEF,
  ROOM_TYPES,
  type LeadBriefDraft,
  type MissingFieldQuestion,
  type ProposalDocument,
  type QuickEstimate,
  type RoomScenario,
  type StyleProfile
} from "@/lib/types";

const ROOM_LABELS: Record<(typeof ROOM_TYPES)[number], string> = {
  living: "Phòng khách",
  kitchen: "Bếp",
  master_bedroom: "Phòng ngủ master",
  small_bedroom: "Phòng ngủ nhỏ"
};

const DEFAULT_STYLE_PROFILE: StyleProfile = {
  presetId: null,
  referenceImageUrls: [],
  freeTextEdits: "",
  negativeConstraints: ""
};

const STEP_CONFIG = [
  { value: "intake", label: "Intake", description: "Trích xuất dữ liệu từ chat + floorplan" },
  { value: "brief", label: "Lead Brief", description: "Chuẩn hóa thông tin khách và căn hộ" },
  { value: "style", label: "Style", description: "Preset + ảnh tham chiếu + chỉnh sửa" },
  { value: "render", label: "Render", description: "Xem và chọn concept theo phòng" },
  { value: "quote", label: "Quote", description: "Báo giá nhanh theo diện tích + gói" },
  { value: "proposal", label: "Proposal", description: "Xuất PDF để gửi khách" }
] as const;

type WorkspaceStep = (typeof STEP_CONFIG)[number]["value"];
const WORKSPACE_STEP_VALUES = new Set<WorkspaceStep>(STEP_CONFIG.map((step) => step.value));

function mergeDraft(current: LeadBriefDraft, incoming: LeadBriefDraft): LeadBriefDraft {
  return {
    clientName: incoming.clientName || current.clientName,
    phone: incoming.phone || current.phone,
    projectAddress: incoming.projectAddress || current.projectAddress,
    towerCode: incoming.towerCode || current.towerCode,
    unitCode: incoming.unitCode || current.unitCode,
    areaM2: incoming.areaM2 ?? current.areaM2,
    handoverStatus: incoming.handoverStatus !== "unknown" ? incoming.handoverStatus : current.handoverStatus,
    styleIntent: incoming.styleIntent || current.styleIntent,
    budgetRange: incoming.budgetRange || current.budgetRange,
    moveInDate: incoming.moveInDate || current.moveInDate,
    notes: [current.notes, incoming.notes].filter(Boolean).join("\n")
  };
}

function parseLinesToUrls(text: string): string[] {
  return text
    .split(/\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function appendUrlsAsLines(source: string, incoming: string[]): string {
  const merged = [...parseLinesToUrls(source)];
  for (const item of incoming) {
    if (!merged.includes(item)) {
      merged.push(item);
    }
  }
  return merged.join("\n");
}

function fmtVnd(value: number): string {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0
  }).format(value);
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Đã xảy ra lỗi";
}

function parseWorkspaceStep(status?: string | null): WorkspaceStep {
  if (!status) {
    return "intake";
  }

  return WORKSPACE_STEP_VALUES.has(status as WorkspaceStep) ? (status as WorkspaceStep) : "intake";
}

export function ProjectWorkspace({ projectId }: { projectId: string }) {
  const [detail, setDetail] = useState<ProjectDetailResponse | null>(null);
  const [styles, setStyles] = useState<Array<{ id: string; nameVi: string; promptVersion: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeStep, setActiveStep] = useState<WorkspaceStep>("intake");

  const [chatText, setChatText] = useState("");
  const [chatScreenshotUrlsRaw, setChatScreenshotUrlsRaw] = useState("");
  const [floorplanText, setFloorplanText] = useState("");
  const [floorplanImageUrlsRaw, setFloorplanImageUrlsRaw] = useState("");

  const [briefDraft, setBriefDraft] = useState<LeadBriefDraft>(DEFAULT_LEAD_BRIEF);
  const [missingQuestions, setMissingQuestions] = useState<MissingFieldQuestion[]>([]);
  const [styleProfile, setStyleProfile] = useState<StyleProfile>(DEFAULT_STYLE_PROFILE);

  const [selectedRoomTypes, setSelectedRoomTypes] = useState<Array<(typeof ROOM_TYPES)[number]>>([...ROOM_TYPES]);
  const [scenarios, setScenarios] = useState<RoomScenario[]>([]);
  const [quote, setQuote] = useState<QuickEstimate | null>(null);
  const [proposal, setProposal] = useState<ProposalDocument | null>(null);

  const [packageTier, setPackageTier] = useState("standard");
  const [roomAddOnsRaw, setRoomAddOnsRaw] = useState("curtain, island-kitchen");

  const [working, setWorking] = useState<string | null>(null);
  const isUploading = Boolean(working?.startsWith("upload-"));

  const briefReady = Boolean(briefDraft.areaM2 && briefDraft.projectAddress.trim());
  const styleReady = Boolean(
    styleProfile.presetId || styleProfile.freeTextEdits.trim().length > 0 || styleProfile.referenceImageUrls.length > 0
  );
  const renderReady = scenarios.length > 0;
  const quoteReady = Boolean(quote);
  const proposalReady = Boolean(proposal);

  const completedStepCount = [briefReady, styleReady, renderReady, quoteReady, proposalReady].filter(Boolean).length;

  const currentStepIndex = useMemo(
    () => STEP_CONFIG.findIndex((step) => step.value === activeStep),
    [activeStep]
  );

  const selectedStyleName = useMemo(() => {
    if (!styleProfile.presetId) {
      return "Tự do";
    }

    return styles.find((style) => style.id === styleProfile.presetId)?.nameVi ?? "Preset không tồn tại";
  }, [styleProfile.presetId, styles]);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const [projectDetail, styleRows] = await Promise.all([apiGetProject(projectId), apiListStyles()]);
      setDetail(projectDetail);
      setStyles(styleRows.map((item) => ({ id: item.id, nameVi: item.nameVi, promptVersion: item.promptVersion })));

      setBriefDraft(projectDetail.brief ?? DEFAULT_LEAD_BRIEF);
      setStyleProfile(projectDetail.styleProfile ?? DEFAULT_STYLE_PROFILE);
      setScenarios(projectDetail.scenarios ?? []);
      setQuote(projectDetail.quote ?? null);
      setProposal(projectDetail.proposal ?? null);
      setActiveStep(parseWorkspaceStep(projectDetail.project.status));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  function getStepStatus(step: WorkspaceStep): "done" | "current" | "pending" {
    if (step === activeStep) {
      return "current";
    }

    if (step === "intake") {
      return briefReady ? "done" : "pending";
    }
    if (step === "brief") {
      return briefReady ? "done" : "pending";
    }
    if (step === "style") {
      return styleReady ? "done" : "pending";
    }
    if (step === "render") {
      return renderReady ? "done" : "pending";
    }
    if (step === "quote") {
      return quoteReady ? "done" : "pending";
    }
    return proposalReady ? "done" : "pending";
  }

  function goToPreviousStep() {
    if (currentStepIndex <= 0) {
      return;
    }

    setActiveStep(STEP_CONFIG[currentStepIndex - 1].value);
  }

  function goToNextStep() {
    if (currentStepIndex >= STEP_CONFIG.length - 1) {
      return;
    }

    setActiveStep(STEP_CONFIG[currentStepIndex + 1].value);
  }

  async function handleParseChat() {
    try {
      setWorking("parse-chat");
      setError(null);

      const parsed = await apiParseChat({
        projectId,
        chatText,
        screenshotUrls: parseLinesToUrls(chatScreenshotUrlsRaw)
      });

      setBriefDraft((current) => mergeDraft(current, parsed.draft));
      setMissingQuestions(parsed.missingQuestions);
      setActiveStep("brief");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setWorking(null);
    }
  }

  async function handleParseFloorplan() {
    try {
      setWorking("parse-floorplan");
      setError(null);

      const parsed = await apiParseFloorplan({
        projectId,
        floorplanText,
        floorplanImageUrls: parseLinesToUrls(floorplanImageUrlsRaw)
      });

      setBriefDraft((current) => mergeDraft(current, parsed.draft));
      setMissingQuestions((current) => {
        const merged = new Map<string, MissingFieldQuestion>();
        for (const item of [...current, ...parsed.missingQuestions]) {
          const existing = merged.get(item.field);
          if (!existing || item.confidence > existing.confidence) {
            merged.set(item.field, item);
          }
        }
        return [...merged.values()];
      });
      setActiveStep("brief");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setWorking(null);
    }
  }

  async function handleConfirmBrief() {
    try {
      setWorking("confirm-brief");
      setError(null);
      const saved = await apiConfirmBrief({
        projectId,
        draft: {
          ...briefDraft,
          areaM2: briefDraft.areaM2 === null ? null : Number(briefDraft.areaM2)
        }
      });
      setBriefDraft(saved);
      setActiveStep("style");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setWorking(null);
    }
  }

  async function handleGenerateScenarios() {
    try {
      setWorking("generate-scenarios");
      setError(null);
      const data = await apiGenerateScenarios({
        projectId,
        roomTypes: selectedRoomTypes,
        styleProfile
      });
      setScenarios(data);
      setActiveStep("render");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setWorking(null);
    }
  }

  async function handleGenerateQuote() {
    try {
      setWorking("generate-quote");
      setError(null);
      const generated = await apiGenerateQuickQuote({
        projectId,
        packageTier,
        roomAddOns: parseLinesToUrls(roomAddOnsRaw)
      });
      setQuote(generated);
      setActiveStep("proposal");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setWorking(null);
    }
  }

  async function handleGenerateProposal() {
    try {
      setWorking("generate-proposal");
      setError(null);
      const generated = await apiGenerateProposal({
        projectId,
        quoteEstimateId: quote?.id,
        scenarioIds: scenarios.map((scenario) => scenario.id).filter((id): id is string => Boolean(id))
      });
      setProposal(generated);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setWorking(null);
    }
  }

  function toggleRoom(roomType: (typeof ROOM_TYPES)[number]) {
    setSelectedRoomTypes((current) => {
      if (current.includes(roomType)) {
        return current.filter((item) => item !== roomType);
      }
      return [...current, roomType];
    });
  }

  async function handleUploadImages(target: "chat" | "floorplan" | "style", files: FileList | null) {
    if (!files?.length) {
      return;
    }

    try {
      setWorking(`upload-${target}`);
      setError(null);

      const purpose = target === "chat" ? "chat_screenshot" : target === "floorplan" ? "floorplan" : "style_reference";
      const uploaded = await Promise.all(
        Array.from(files).map((file) =>
          apiUploadProjectImage({
            projectId,
            file,
            purpose
          })
        )
      );
      const uploadedUrls = uploaded.map((item) => item.assetRef);

      if (target === "chat") {
        setChatScreenshotUrlsRaw((current) => appendUrlsAsLines(current, uploadedUrls));
        return;
      }

      if (target === "floorplan") {
        setFloorplanImageUrlsRaw((current) => appendUrlsAsLines(current, uploadedUrls));
        return;
      }

      setStyleProfile((current) => ({
        ...current,
        referenceImageUrls: [...new Set([...current.referenceImageUrls, ...uploadedUrls])]
      }));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setWorking(null);
    }
  }

  if (loading) {
    return (
      <MobileShell title="Đang tải workspace...">
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </MobileShell>
    );
  }

  if (!detail) {
    return (
      <MobileShell title="Không tìm thấy project">
        <Card>
          <CardContent>
            <p className="text-sm text-destructive">{error ?? "Project không tồn tại hoặc bạn không có quyền truy cập"}</p>
          </CardContent>
        </Card>
      </MobileShell>
    );
  }

  return (
    <MobileShell
      title={detail.project.projectName}
      subtitle={`Project ID: ${detail.project.id}`}
      rightSlot={
        <Button size="sm" variant="outline" onClick={() => void load()}>
          Làm mới
        </Button>
      }
    >
      {error ? (
        <Card className="mb-4 border-destructive/40 bg-destructive/5">
          <CardContent className="pt-4">
            <p className="text-sm text-destructive">{error}</p>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base sm:text-lg">Tiến độ xử lý proposal</CardTitle>
              <CardDescription>Đi theo luồng từng bước để tạo đề xuất nhanh, rõ và nhất quán.</CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline">{briefReady ? "Brief: OK" : "Brief: thiếu"}</Badge>
              <Badge variant="outline">{renderReady ? `${scenarios.length} scenario` : "Chưa render"}</Badge>
              <Badge variant="outline">{quoteReady ? "Quote: OK" : "Chưa quote"}</Badge>
              <Badge variant="outline">{proposalReady ? "PDF: OK" : "Chưa PDF"}</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-medium">Hoàn thành</span>
            <span className="text-muted-foreground">{completedStepCount}/5</span>
          </div>
          <Progress value={(completedStepCount / 5) * 100} />
        </CardContent>
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="hidden xl:block">
          <Card className="sticky top-24">
            <CardHeader>
              <CardTitle className="text-base">Các bước</CardTitle>
              <CardDescription>Chuyển nhanh giữa các màn hình tác vụ.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {STEP_CONFIG.map((step, index) => {
                const status = getStepStatus(step.value);
                return (
                  <button
                    key={step.value}
                    type="button"
                    onClick={() => setActiveStep(step.value)}
                    className={`w-full rounded-lg border p-3 text-left transition ${
                      status === "current"
                        ? "border-primary bg-primary/10"
                        : status === "done"
                          ? "border-emerald-300 bg-emerald-50 hover:bg-emerald-100"
                          : "hover:bg-muted"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium">{index + 1}. {step.label}</p>
                      <Badge variant={status === "done" ? "secondary" : "outline"}>
                        {status === "done" ? "Xong" : status === "current" ? "Đang làm" : "Chờ"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{step.description}</p>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        </aside>

        <section className="space-y-4">
          <Card className="xl:hidden">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Điều hướng bước</CardTitle>
              <CardDescription>Chọn bước hoặc dùng nút Trước/Sau.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Select value={activeStep} onValueChange={(value) => setActiveStep((value ?? "intake") as WorkspaceStep)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STEP_CONFIG.map((step, index) => (
                    <SelectItem key={step.value} value={step.value}>
                      {index + 1}. {step.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex items-center justify-between gap-2">
                <Button variant="outline" onClick={goToPreviousStep} disabled={currentStepIndex <= 0}>
                  Bước trước
                </Button>
                <Button variant="outline" onClick={goToNextStep} disabled={currentStepIndex >= STEP_CONFIG.length - 1}>
                  Bước sau
                </Button>
              </div>
            </CardContent>
          </Card>

          {activeStep === "intake" ? (
            <div className="grid gap-3 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Parse chat Zalo</CardTitle>
                  <CardDescription>Trích xuất nhanh thông tin khách từ hội thoại và ảnh chụp chat.</CardDescription>
                </CardHeader>
                <CardContent>
                  <FieldGroup>
                    <Field>
                      <FieldLabel>Hội thoại text</FieldLabel>
                      <Textarea
                        value={chatText}
                        onChange={(event) => setChatText(event.target.value)}
                        placeholder="Paste nội dung chat..."
                        className="min-h-32"
                      />
                    </Field>
                    <Field>
                      <FieldLabel>Screenshot URLs (mỗi dòng 1 URL) hoặc upload ảnh</FieldLabel>
                      <Textarea
                        value={chatScreenshotUrlsRaw}
                        onChange={(event) => setChatScreenshotUrlsRaw(event.target.value)}
                        placeholder="https://..."
                        className="min-h-20"
                      />
                      <Input
                        className="mt-2"
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={Boolean(working)}
                        onChange={(event) => {
                          void handleUploadImages("chat", event.target.files);
                          event.target.value = "";
                        }}
                      />
                      {working === "upload-chat" ? <p className="mt-1 text-xs text-muted-foreground">Đang upload ảnh chat...</p> : null}
                    </Field>
                  </FieldGroup>
                </CardContent>
                <CardFooter className="justify-end">
                  <Button disabled={working === "parse-chat" || isUploading} onClick={handleParseChat}>
                    {working === "parse-chat" ? "Đang parse..." : "Parse chat"}
                  </Button>
                </CardFooter>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Parse floor plan</CardTitle>
                  <CardDescription>Đọc mô tả mặt bằng hoặc URL bản vẽ để bổ sung dữ liệu căn hộ.</CardDescription>
                </CardHeader>
                <CardContent>
                  <FieldGroup>
                    <Field>
                      <FieldLabel>Floorplan text</FieldLabel>
                      <Textarea
                        value={floorplanText}
                        onChange={(event) => setFloorplanText(event.target.value)}
                        placeholder="VD: Tòa SF2, căn 8A, 77m2..."
                        className="min-h-24"
                      />
                    </Field>
                    <Field>
                      <FieldLabel>Floorplan URLs hoặc upload ảnh</FieldLabel>
                      <Textarea
                        value={floorplanImageUrlsRaw}
                        onChange={(event) => setFloorplanImageUrlsRaw(event.target.value)}
                        placeholder="https://..."
                        className="min-h-20"
                      />
                      <Input
                        className="mt-2"
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={Boolean(working)}
                        onChange={(event) => {
                          void handleUploadImages("floorplan", event.target.files);
                          event.target.value = "";
                        }}
                      />
                      {working === "upload-floorplan" ? <p className="mt-1 text-xs text-muted-foreground">Đang upload ảnh floorplan...</p> : null}
                    </Field>
                  </FieldGroup>
                </CardContent>
                <CardFooter className="justify-end">
                  <Button disabled={working === "parse-floorplan" || isUploading} onClick={handleParseFloorplan}>
                    {working === "parse-floorplan" ? "Đang parse..." : "Parse floorplan"}
                  </Button>
                </CardFooter>
              </Card>
            </div>
          ) : null}

          {activeStep === "brief" ? (
            <Card>
              <CardHeader>
                <CardTitle>Xác nhận lead brief</CardTitle>
                <CardDescription>Điền đủ thông tin chính để hệ thống render và báo giá chính xác hơn.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel>Tên khách</FieldLabel>
                    <Input value={briefDraft.clientName} onChange={(event) => setBriefDraft((x) => ({ ...x, clientName: event.target.value }))} />
                  </Field>
                  <Field>
                    <FieldLabel>Số điện thoại</FieldLabel>
                    <Input value={briefDraft.phone} onChange={(event) => setBriefDraft((x) => ({ ...x, phone: event.target.value }))} />
                  </Field>
                  <Field className="sm:col-span-2">
                    <FieldLabel>Địa chỉ công trình</FieldLabel>
                    <Input value={briefDraft.projectAddress} onChange={(event) => setBriefDraft((x) => ({ ...x, projectAddress: event.target.value }))} />
                  </Field>
                  <Field>
                    <FieldLabel>Tòa</FieldLabel>
                    <Input value={briefDraft.towerCode} onChange={(event) => setBriefDraft((x) => ({ ...x, towerCode: event.target.value }))} />
                  </Field>
                  <Field>
                    <FieldLabel>Căn/Trục</FieldLabel>
                    <Input value={briefDraft.unitCode} onChange={(event) => setBriefDraft((x) => ({ ...x, unitCode: event.target.value }))} />
                  </Field>
                  <Field>
                    <FieldLabel>Diện tích (m2)</FieldLabel>
                    <Input
                      type="number"
                      value={briefDraft.areaM2 ?? ""}
                      onChange={(event) => setBriefDraft((x) => ({ ...x, areaM2: event.target.value ? Number(event.target.value) : null }))}
                    />
                  </Field>
                  <Field>
                    <FieldLabel>Trạng thái bàn giao</FieldLabel>
                    <Select
                      value={briefDraft.handoverStatus}
                      onValueChange={(value) =>
                        setBriefDraft((x) => ({
                          ...x,
                          handoverStatus: value ?? "unknown"
                        }))
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Chọn trạng thái" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="unknown">Unknown</SelectItem>
                        <SelectItem value="not_handover">Chưa nhận nhà</SelectItem>
                        <SelectItem value="handovered">Đã nhận nhà</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel>Phong cách mong muốn</FieldLabel>
                    <Input value={briefDraft.styleIntent} onChange={(event) => setBriefDraft((x) => ({ ...x, styleIntent: event.target.value }))} placeholder="Modern, Japandi..." />
                  </Field>
                  <Field>
                    <FieldLabel>Ngân sách</FieldLabel>
                    <Input value={briefDraft.budgetRange} onChange={(event) => setBriefDraft((x) => ({ ...x, budgetRange: event.target.value }))} placeholder="VD: 200-250tr" />
                  </Field>
                  <Field>
                    <FieldLabel>Thời điểm vào ở</FieldLabel>
                    <Input value={briefDraft.moveInDate} onChange={(event) => setBriefDraft((x) => ({ ...x, moveInDate: event.target.value }))} placeholder="VD: sau Tết" />
                  </Field>
                  <Field className="sm:col-span-2">
                    <FieldLabel>Ghi chú</FieldLabel>
                    <Textarea value={briefDraft.notes} onChange={(event) => setBriefDraft((x) => ({ ...x, notes: event.target.value }))} className="min-h-24" />
                  </Field>
                </div>

                {missingQuestions.length > 0 ? (
                  <div className="mt-4 rounded-lg border bg-muted/40 p-3">
                    <p className="text-sm font-medium">Câu hỏi AI gợi ý nên hỏi thêm</p>
                    <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                      {missingQuestions.map((item) => (
                        <li key={`${item.field}-${item.questionVi}`}>
                          - {item.questionVi} ({Math.round(item.confidence * 100)}%)
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </CardContent>
              <CardFooter className="justify-between">
                <Button variant="outline" onClick={() => setActiveStep("intake")}>Quay lại Intake</Button>
                <Button disabled={working === "confirm-brief"} onClick={handleConfirmBrief}>
                  {working === "confirm-brief" ? "Đang lưu..." : "Lưu lead brief"}
                </Button>
              </CardFooter>
            </Card>
          ) : null}

          {activeStep === "style" ? (
            <Card>
              <CardHeader>
                <CardTitle>Style composer</CardTitle>
                <CardDescription>Trộn preset, ảnh tham chiếu và chỉnh sửa tự do trước khi tạo render.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
                  <FieldGroup>
                    <Field>
                      <FieldLabel>Preset style</FieldLabel>
                      <Select
                        value={styleProfile.presetId ?? "none"}
                        onValueChange={(value) =>
                          setStyleProfile((current) => ({
                            ...current,
                            presetId: value === "none" ? null : value
                          }))
                        }
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Chọn preset" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Không dùng preset</SelectItem>
                          {styles.map((style) => (
                            <SelectItem key={style.id} value={style.id}>{style.nameVi}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>

                    <Field>
                      <FieldLabel>Reference image URLs hoặc upload ảnh</FieldLabel>
                      <Textarea
                        className="min-h-20"
                        placeholder="https://image-1\nhttps://image-2"
                        value={styleProfile.referenceImageUrls.join("\n")}
                        onChange={(event) =>
                          setStyleProfile((current) => ({
                            ...current,
                            referenceImageUrls: parseLinesToUrls(event.target.value)
                          }))
                        }
                      />
                      <Input
                        className="mt-2"
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={Boolean(working)}
                        onChange={(event) => {
                          void handleUploadImages("style", event.target.files);
                          event.target.value = "";
                        }}
                      />
                      {working === "upload-style" ? <p className="mt-1 text-xs text-muted-foreground">Đang upload ảnh tham chiếu...</p> : null}
                    </Field>

                    <Field>
                      <FieldLabel>Free text edits</FieldLabel>
                      <Textarea
                        className="min-h-20"
                        placeholder="VD: tone gỗ sáng, tối ưu cho gia đình có em bé"
                        value={styleProfile.freeTextEdits}
                        onChange={(event) => setStyleProfile((current) => ({ ...current, freeTextEdits: event.target.value }))}
                      />
                    </Field>

                    <Field>
                      <FieldLabel>Negative constraints</FieldLabel>
                      <Textarea
                        className="min-h-20"
                        placeholder="VD: tránh màu quá tối, tránh layout rườm rà"
                        value={styleProfile.negativeConstraints}
                        onChange={(event) => setStyleProfile((current) => ({ ...current, negativeConstraints: event.target.value }))}
                      />
                    </Field>
                  </FieldGroup>

                  <Card className="h-fit" size="sm">
                    <CardHeader>
                      <CardTitle className="text-sm">Tóm tắt lựa chọn</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm">
                      <p><span className="text-muted-foreground">Preset:</span> {selectedStyleName}</p>
                      <p><span className="text-muted-foreground">Ảnh tham chiếu:</span> {styleProfile.referenceImageUrls.length}</p>
                      <p><span className="text-muted-foreground">Ràng buộc:</span> {styleProfile.negativeConstraints ? "Có" : "Chưa có"}</p>
                      <Separator />
                      <Field>
                        <FieldLabel>Phòng cần render</FieldLabel>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {ROOM_TYPES.map((roomType) => {
                            const active = selectedRoomTypes.includes(roomType);
                            return (
                              <Button key={roomType} variant={active ? "default" : "outline"} size="sm" onClick={() => toggleRoom(roomType)}>
                                {ROOM_LABELS[roomType]}
                              </Button>
                            );
                          })}
                        </div>
                      </Field>
                    </CardContent>
                  </Card>
                </div>
              </CardContent>
              <CardFooter className="justify-between">
                <Button variant="outline" onClick={() => setActiveStep("brief")}>Quay lại Brief</Button>
                <Button disabled={working === "generate-scenarios" || selectedRoomTypes.length === 0 || isUploading} onClick={handleGenerateScenarios}>
                  {working === "generate-scenarios" ? "Đang tạo render..." : "Tạo room concepts"}
                </Button>
              </CardFooter>
            </Card>
          ) : null}

          {activeStep === "render" ? (
            <Card>
              <CardHeader>
                <CardTitle>Render outputs</CardTitle>
                <CardDescription>Chọn phương án theo từng phòng trước khi sang bước báo giá.</CardDescription>
              </CardHeader>
              <CardContent>
                {scenarios.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Chưa có scenario. Quay lại bước Style để tạo render.</p>
                ) : (
                  <div className="space-y-4">
                    {scenarios.map((scenario) => (
                      <div key={scenario.id ?? `${scenario.roomType}-${scenario.promptVersion}`} className="rounded-lg border p-3">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <p className="text-sm font-medium">{ROOM_LABELS[scenario.roomType]}</p>
                          <Badge variant="outline">{scenario.promptVersion}</Badge>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                          {scenario.renderUrls.map((url, idx) => (
                            <a key={`${scenario.id}-${idx}`} href={url} target="_blank" rel="noreferrer" className="group block overflow-hidden rounded-md border">
                              <Image src={url} alt={`${scenario.roomType}-${idx}`} width={640} height={400} unoptimized className="h-40 w-full object-cover transition-transform group-hover:scale-[1.02]" />
                            </a>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
              <CardFooter className="justify-between">
                <Button variant="outline" onClick={() => setActiveStep("style")}>Quay lại Style</Button>
                <Button onClick={() => setActiveStep("quote")} disabled={!renderReady}>Sang bước Quote</Button>
              </CardFooter>
            </Card>
          ) : null}

          {activeStep === "quote" ? (
            <Card>
              <CardHeader>
                <CardTitle>Quick estimate</CardTitle>
                <CardDescription>Tạo báo giá nhanh để chốt khung ngân sách trước khi xuất proposal.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel>Package tier</FieldLabel>
                    <Select value={packageTier} onValueChange={(value) => setPackageTier(value ?? "standard")}>
                      <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="basic">basic</SelectItem>
                        <SelectItem value="standard">standard</SelectItem>
                        <SelectItem value="premium">premium</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field className="sm:col-span-2">
                    <FieldLabel>Add-ons (comma hoặc mỗi dòng)</FieldLabel>
                    <Textarea className="min-h-20" value={roomAddOnsRaw} onChange={(event) => setRoomAddOnsRaw(event.target.value)} placeholder="curtain, island-kitchen" />
                  </Field>
                </div>

                <div className="mt-3 flex justify-end">
                  <Button disabled={working === "generate-quote"} onClick={handleGenerateQuote}>
                    {working === "generate-quote" ? "Đang tính..." : "Tính báo giá nhanh"}
                  </Button>
                </div>

                {quote ? (
                  <div className="mt-4 rounded-lg border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Metric</TableHead>
                          <TableHead>Value</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        <TableRow><TableCell>Area</TableCell><TableCell>{quote.areaM2} m2</TableCell></TableRow>
                        <TableRow><TableCell>Tier</TableCell><TableCell>{quote.packageTier}</TableCell></TableRow>
                        <TableRow><TableCell>Subtotal</TableCell><TableCell>{fmtVnd(quote.subtotal)}</TableCell></TableRow>
                        <TableRow><TableCell>Range</TableCell><TableCell>{fmtVnd(quote.rangeMin)} - {fmtVnd(quote.rangeMax)}</TableCell></TableRow>
                      </TableBody>
                    </Table>
                    <div className="border-t px-3 py-3 text-xs text-muted-foreground">
                      <p className="font-medium text-foreground">Exclusions</p>
                      <ul className="mt-1 space-y-1">
                        {quote.exclusions.map((item) => (
                          <li key={item}>- {item}</li>
                        ))}
                      </ul>
                      <p className="mt-2">{quote.disclaimerVi}</p>
                    </div>
                  </div>
                ) : null}
              </CardContent>
              <CardFooter className="justify-between">
                <Button variant="outline" onClick={() => setActiveStep("render")}>Quay lại Render</Button>
                <Button onClick={() => setActiveStep("proposal")} disabled={!quoteReady}>Sang bước Proposal</Button>
              </CardFooter>
            </Card>
          ) : null}

          {activeStep === "proposal" ? (
            <Card>
              <CardHeader>
                <CardTitle>Proposal PDF</CardTitle>
                <CardDescription>Xuất bản proposal cuối để sales tải về và gửi khách qua Zalo.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{scenarios.length} scenarios</Badge>
                  <Badge variant="outline">{quote ? "Quote ready" : "Quote missing"}</Badge>
                </div>

                <div className="mt-3 flex justify-end">
                  <Button disabled={working === "generate-proposal" || !quote || scenarios.length === 0} onClick={handleGenerateProposal}>
                    {working === "generate-proposal" ? "Đang tạo PDF..." : "Generate proposal"}
                  </Button>
                </div>

                {proposal ? (
                  <div className="mt-4 rounded-lg border p-3">
                    <p className="text-sm font-medium">Bản proposal mới nhất</p>
                    <p className="mt-1 text-xs text-muted-foreground">Tạo lúc: {new Date(proposal.generatedAt).toLocaleString()}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <a href={proposal.pdfUrl} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center rounded-lg border px-3 text-sm font-medium hover:bg-muted">Mở PDF</a>
                      <a href={proposal.pdfUrl} download className="inline-flex h-8 items-center rounded-lg border px-3 text-sm font-medium hover:bg-muted">Tải PDF</a>
                    </div>
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-muted-foreground">Chưa có proposal. Tạo quote và scenarios trước.</p>
                )}
              </CardContent>
              <CardFooter className="justify-between">
                <Button variant="outline" onClick={() => setActiveStep("quote")}>Quay lại Quote</Button>
                <Button variant="outline" onClick={() => void load()}>Làm mới dữ liệu</Button>
              </CardFooter>
            </Card>
          ) : null}
        </section>
      </div>
    </MobileShell>
  );
}
