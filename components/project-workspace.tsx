"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { MobileShell } from "@/components/mobile-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  living: "Phong khach",
  kitchen: "Bep",
  master_bedroom: "Phong ngu master",
  small_bedroom: "Phong ngu nho"
};

const DEFAULT_STYLE_PROFILE: StyleProfile = {
  presetId: null,
  referenceImageUrls: [],
  freeTextEdits: "",
  negativeConstraints: ""
};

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

function fmtVnd(value: number): string {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0
  }).format(value);
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Da xay ra loi";
}

export function ProjectWorkspace({ projectId }: { projectId: string }) {
  const [detail, setDetail] = useState<ProjectDetailResponse | null>(null);
  const [styles, setStyles] = useState<Array<{ id: string; nameVi: string; promptVersion: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedStyleName = useMemo(() => {
    if (!styleProfile.presetId) {
      return "Tu do";
    }

    return styles.find((style) => style.id === styleProfile.presetId)?.nameVi ?? "Preset khong ton tai";
  }, [styleProfile.presetId, styles]);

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

  if (loading) {
    return (
      <MobileShell title="Dang tai workspace...">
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
      <MobileShell title="Khong tim thay project">
        <Card>
          <CardContent>
            <p className="text-sm text-destructive">{error ?? "Project khong ton tai hoac ban khong co quyen truy cap"}</p>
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
          Refresh
        </Button>
      }
    >
      {error ? <p className="mb-3 text-sm text-destructive">{error}</p> : null}

      <Tabs defaultValue="intake" className="gap-3">
        <TabsList className="w-full justify-start overflow-x-auto" variant="line">
          <TabsTrigger value="intake">1. Intake</TabsTrigger>
          <TabsTrigger value="brief">2. Brief</TabsTrigger>
          <TabsTrigger value="style">3. Style</TabsTrigger>
          <TabsTrigger value="render">4. Render</TabsTrigger>
          <TabsTrigger value="quote">5. Quote</TabsTrigger>
          <TabsTrigger value="proposal">6. Proposal</TabsTrigger>
        </TabsList>

        <TabsContent value="intake">
          <div className="grid gap-3 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Parse chat Zalo</CardTitle>
                <CardDescription>Paste hoi thoai va URL screenshot de AI trich xuat thong tin lead.</CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <Field>
                    <FieldLabel>Hoi thoai text</FieldLabel>
                    <Textarea
                      value={chatText}
                      onChange={(event) => setChatText(event.target.value)}
                      placeholder="Paste noi dung chat..."
                      className="min-h-32"
                    />
                  </Field>
                  <Field>
                    <FieldLabel>Screenshot URLs (moi dong 1 URL)</FieldLabel>
                    <Textarea
                      value={chatScreenshotUrlsRaw}
                      onChange={(event) => setChatScreenshotUrlsRaw(event.target.value)}
                      placeholder="https://..."
                      className="min-h-20"
                    />
                  </Field>
                </FieldGroup>
              </CardContent>
              <CardFooter className="justify-end">
                <Button disabled={working === "parse-chat"} onClick={handleParseChat}>
                  {working === "parse-chat" ? "Dang parse..." : "Parse chat"}
                </Button>
              </CardFooter>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Parse floor plan</CardTitle>
                <CardDescription>Paste mo ta mat bang hoac URL image/PDF de bo sung du lieu dien tich.</CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <Field>
                    <FieldLabel>Floorplan text</FieldLabel>
                    <Textarea
                      value={floorplanText}
                      onChange={(event) => setFloorplanText(event.target.value)}
                      placeholder="VD: Toa SF2, can 8A, 77m2..."
                      className="min-h-24"
                    />
                  </Field>
                  <Field>
                    <FieldLabel>Floorplan URLs</FieldLabel>
                    <Textarea
                      value={floorplanImageUrlsRaw}
                      onChange={(event) => setFloorplanImageUrlsRaw(event.target.value)}
                      placeholder="https://..."
                      className="min-h-20"
                    />
                  </Field>
                </FieldGroup>
              </CardContent>
              <CardFooter className="justify-end">
                <Button disabled={working === "parse-floorplan"} onClick={handleParseFloorplan}>
                  {working === "parse-floorplan" ? "Dang parse..." : "Parse floorplan"}
                </Button>
              </CardFooter>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="brief">
          <Card>
            <CardHeader>
              <CardTitle>Xac nhan lead brief</CardTitle>
              <CardDescription>Chinh sua nhanh truoc khi sinh render va bao gia.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel>Ten khach</FieldLabel>
                  <Input value={briefDraft.clientName} onChange={(event) => setBriefDraft((x) => ({ ...x, clientName: event.target.value }))} />
                </Field>
                <Field>
                  <FieldLabel>So dien thoai</FieldLabel>
                  <Input value={briefDraft.phone} onChange={(event) => setBriefDraft((x) => ({ ...x, phone: event.target.value }))} />
                </Field>
                <Field className="sm:col-span-2">
                  <FieldLabel>Dia chi cong trinh</FieldLabel>
                  <Input
                    value={briefDraft.projectAddress}
                    onChange={(event) => setBriefDraft((x) => ({ ...x, projectAddress: event.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel>Toa</FieldLabel>
                  <Input value={briefDraft.towerCode} onChange={(event) => setBriefDraft((x) => ({ ...x, towerCode: event.target.value }))} />
                </Field>
                <Field>
                  <FieldLabel>Can/Truc</FieldLabel>
                  <Input value={briefDraft.unitCode} onChange={(event) => setBriefDraft((x) => ({ ...x, unitCode: event.target.value }))} />
                </Field>
                <Field>
                  <FieldLabel>Dien tich (m2)</FieldLabel>
                  <Input
                    type="number"
                    value={briefDraft.areaM2 ?? ""}
                    onChange={(event) =>
                      setBriefDraft((x) => ({ ...x, areaM2: event.target.value ? Number(event.target.value) : null }))
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel>Trang thai ban giao</FieldLabel>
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
                      <SelectValue placeholder="Chon trang thai" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unknown">Unknown</SelectItem>
                      <SelectItem value="not_handover">Chua nhan nha</SelectItem>
                      <SelectItem value="handovered">Da nhan nha</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel>Phong cach mong muon</FieldLabel>
                  <Input
                    value={briefDraft.styleIntent}
                    onChange={(event) => setBriefDraft((x) => ({ ...x, styleIntent: event.target.value }))}
                    placeholder="Modern, Japandi..."
                  />
                </Field>
                <Field>
                  <FieldLabel>Ngan sach</FieldLabel>
                  <Input
                    value={briefDraft.budgetRange}
                    onChange={(event) => setBriefDraft((x) => ({ ...x, budgetRange: event.target.value }))}
                    placeholder="VD: 200-250 tr"
                  />
                </Field>
                <Field>
                  <FieldLabel>Thoi diem vao o</FieldLabel>
                  <Input
                    value={briefDraft.moveInDate}
                    onChange={(event) => setBriefDraft((x) => ({ ...x, moveInDate: event.target.value }))}
                    placeholder="VD: sau Tet"
                  />
                </Field>
                <Field className="sm:col-span-2">
                  <FieldLabel>Ghi chu</FieldLabel>
                  <Textarea
                    value={briefDraft.notes}
                    onChange={(event) => setBriefDraft((x) => ({ ...x, notes: event.target.value }))}
                    className="min-h-24"
                  />
                </Field>
              </div>

              {missingQuestions.length > 0 ? (
                <div className="mt-4 rounded-lg border bg-muted/40 p-3">
                  <p className="text-sm font-medium">Cau hoi AI de nghi sales hoi them</p>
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
            <CardFooter className="justify-end">
              <Button disabled={working === "confirm-brief"} onClick={handleConfirmBrief}>
                {working === "confirm-brief" ? "Dang luu..." : "Luu lead brief"}
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        <TabsContent value="style">
          <Card>
            <CardHeader>
              <CardTitle>Style composer</CardTitle>
              <CardDescription>Ket hop preset + reference image + free text edit.</CardDescription>
            </CardHeader>
            <CardContent>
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
                      <SelectValue placeholder="Chon preset" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Khong dung preset</SelectItem>
                      {styles.map((style) => (
                        <SelectItem key={style.id} value={style.id}>
                          {style.nameVi}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="mt-1 text-xs text-muted-foreground">Dang chon: {selectedStyleName}</p>
                </Field>

                <Field>
                  <FieldLabel>Reference image URLs</FieldLabel>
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
                </Field>

                <Field>
                  <FieldLabel>Free text edits</FieldLabel>
                  <Textarea
                    className="min-h-20"
                    placeholder="VD: tone go sang, toi uu cho gia dinh co em be"
                    value={styleProfile.freeTextEdits}
                    onChange={(event) => setStyleProfile((current) => ({ ...current, freeTextEdits: event.target.value }))}
                  />
                </Field>

                <Field>
                  <FieldLabel>Negative constraints</FieldLabel>
                  <Textarea
                    className="min-h-20"
                    placeholder="VD: tranh mau qua toi, tranh layout qua ruom ra"
                    value={styleProfile.negativeConstraints}
                    onChange={(event) =>
                      setStyleProfile((current) => ({
                        ...current,
                        negativeConstraints: event.target.value
                      }))
                    }
                  />
                </Field>

                <Field>
                  <FieldLabel>Phong can render</FieldLabel>
                  <div className="flex flex-wrap gap-2">
                    {ROOM_TYPES.map((roomType) => {
                      const active = selectedRoomTypes.includes(roomType);
                      return (
                        <Button
                          key={roomType}
                          variant={active ? "default" : "outline"}
                          size="sm"
                          onClick={() => toggleRoom(roomType)}
                        >
                          {ROOM_LABELS[roomType]}
                        </Button>
                      );
                    })}
                  </div>
                </Field>
              </FieldGroup>
            </CardContent>
            <CardFooter className="justify-end">
              <Button disabled={working === "generate-scenarios" || selectedRoomTypes.length === 0} onClick={handleGenerateScenarios}>
                {working === "generate-scenarios" ? "Dang tao render..." : "Tao room concepts"}
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        <TabsContent value="render">
          <Card>
            <CardHeader>
              <CardTitle>Render outputs</CardTitle>
              <CardDescription>Ket qua concept low-cost cho 4 nhom phong.</CardDescription>
            </CardHeader>
            <CardContent>
              {scenarios.length === 0 ? (
                <p className="text-sm text-muted-foreground">Chua co scenario. Vao tab Style de tao render.</p>
              ) : (
                <div className="space-y-4">
                  {scenarios.map((scenario) => (
                    <div key={scenario.id ?? `${scenario.roomType}-${scenario.promptVersion}`} className="rounded-lg border p-3">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <p className="text-sm font-medium">{ROOM_LABELS[scenario.roomType]}</p>
                        <Badge variant="outline">{scenario.promptVersion}</Badge>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {scenario.renderUrls.map((url, idx) => (
                          <a
                            key={`${scenario.id}-${idx}`}
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="group block overflow-hidden rounded-md border"
                          >
                            <Image
                              src={url}
                              alt={`${scenario.roomType}-${idx}`}
                              width={640}
                              height={400}
                              unoptimized
                              className="h-40 w-full object-cover transition-transform group-hover:scale-[1.02]"
                            />
                          </a>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="quote">
          <Card>
            <CardHeader>
              <CardTitle>Quick estimate</CardTitle>
              <CardDescription>Bao gia nhanh theo dien tich + goi + add-ons.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel>Package tier</FieldLabel>
                  <Select value={packageTier} onValueChange={(value) => setPackageTier(value ?? "standard")}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="basic">basic</SelectItem>
                      <SelectItem value="standard">standard</SelectItem>
                      <SelectItem value="premium">premium</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>

                <Field className="sm:col-span-2">
                  <FieldLabel>Add-ons (comma hoac moi dong)</FieldLabel>
                  <Textarea
                    className="min-h-20"
                    value={roomAddOnsRaw}
                    onChange={(event) => setRoomAddOnsRaw(event.target.value)}
                    placeholder="curtain, island-kitchen"
                  />
                </Field>
              </div>

              <div className="mt-3 flex justify-end">
                <Button disabled={working === "generate-quote"} onClick={handleGenerateQuote}>
                  {working === "generate-quote" ? "Dang tinh..." : "Tinh bao gia nhanh"}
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
                      <TableRow>
                        <TableCell>Area</TableCell>
                        <TableCell>{quote.areaM2} m2</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Tier</TableCell>
                        <TableCell>{quote.packageTier}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Subtotal</TableCell>
                        <TableCell>{fmtVnd(quote.subtotal)}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Range</TableCell>
                        <TableCell>
                          {fmtVnd(quote.rangeMin)} - {fmtVnd(quote.rangeMax)}
                        </TableCell>
                      </TableRow>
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
          </Card>
        </TabsContent>

        <TabsContent value="proposal">
          <Card>
            <CardHeader>
              <CardTitle>Proposal PDF</CardTitle>
              <CardDescription>Generate de xuat hoan chinh de sales tai ve va gui Zalo thu cong.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{scenarios.length} scenarios</Badge>
                <Badge variant="outline">{quote ? "Quote ready" : "Quote missing"}</Badge>
              </div>
              <div className="mt-3 flex justify-end">
                <Button disabled={working === "generate-proposal" || !quote || scenarios.length === 0} onClick={handleGenerateProposal}>
                  {working === "generate-proposal" ? "Dang tao PDF..." : "Generate proposal"}
                </Button>
              </div>

              {proposal ? (
                <div className="mt-4 rounded-lg border p-3">
                  <p className="text-sm font-medium">Ban proposal moi nhat</p>
                  <p className="mt-1 text-xs text-muted-foreground">Generated: {new Date(proposal.generatedAt).toLocaleString()}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a
                      href={proposal.pdfUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 items-center rounded-lg border px-3 text-sm font-medium hover:bg-muted"
                    >
                      Mo PDF
                    </a>
                    <a
                      href={proposal.pdfUrl}
                      download
                      className="inline-flex h-8 items-center rounded-lg border px-3 text-sm font-medium hover:bg-muted"
                    >
                      Tai PDF
                    </a>
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-sm text-muted-foreground">Chua co proposal. Tao quote va scenarios truoc.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </MobileShell>
  );
}
