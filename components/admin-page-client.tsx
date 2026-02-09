"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { MobileShell } from "@/components/mobile-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { apiImportPricebook, apiListPricebook, apiListStyles, apiUpsertStyle } from "@/lib/client-api";

interface StyleForm {
  nameVi: string;
  descriptionVi: string;
  promptTemplate: string;
  promptVersion: string;
}

const DEFAULT_STYLE_FORM: StyleForm = {
  nameVi: "",
  descriptionVi: "",
  promptTemplate: "",
  promptVersion: "v1"
};

const DEFAULT_PRICEBOOK_JSON = JSON.stringify(
  {
    items: [
      { code: "basic", labelVi: "Goi Basic", itemType: "tier_rate", packageTier: "basic", priceValue: 2800000 },
      { code: "standard", labelVi: "Goi Standard", itemType: "tier_rate", packageTier: "standard", priceValue: 3300000 },
      { code: "premium", labelVi: "Goi Premium", itemType: "tier_rate", packageTier: "premium", priceValue: 4200000 },
      { code: "curtain", labelVi: "Rem cua", itemType: "addon", packageTier: null, priceValue: 15000000 },
      { code: "island-kitchen", labelVi: "Dao bep", itemType: "addon", packageTier: null, priceValue: 12000000 }
    ]
  },
  null,
  2
);

export function AdminPageClient() {
  const [styles, setStyles] = useState<Array<{ id: string; nameVi: string; descriptionVi: string; promptVersion: string }>>([]);
  const [pricebook, setPricebook] = useState<
    Array<{
      id?: string;
      code: string;
      labelVi: string;
      itemType: "tier_rate" | "addon";
      packageTier?: string | null;
      priceValue: number;
    }>
  >([]);

  const [styleForm, setStyleForm] = useState<StyleForm>(DEFAULT_STYLE_FORM);
  const [pricebookJson, setPricebookJson] = useState(DEFAULT_PRICEBOOK_JSON);
  const [loading, setLoading] = useState(true);
  const [savingStyle, setSavingStyle] = useState(false);
  const [savingPricebook, setSavingPricebook] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addonCount = useMemo(() => pricebook.filter((item) => item.itemType === "addon").length, [pricebook]);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const [stylesData, pricebookData] = await Promise.all([apiListStyles(), apiListPricebook()]);
      setStyles(stylesData);
      setPricebook(pricebookData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Khong the tai admin data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreateStyle() {
    try {
      setSavingStyle(true);
      setError(null);

      if (!styleForm.nameVi.trim() || !styleForm.promptTemplate.trim()) {
        throw new Error("Nhap ten style va prompt template");
      }

      await apiUpsertStyle({
        nameVi: styleForm.nameVi,
        descriptionVi: styleForm.descriptionVi,
        promptTemplate: styleForm.promptTemplate,
        promptVersion: styleForm.promptVersion
      });

      setStyleForm(DEFAULT_STYLE_FORM);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Khong the luu style");
    } finally {
      setSavingStyle(false);
    }
  }

  async function handleImportPricebook() {
    try {
      setSavingPricebook(true);
      setError(null);

      const parsed = JSON.parse(pricebookJson) as {
        items: Array<{
          code: string;
          labelVi: string;
          itemType: "tier_rate" | "addon";
          packageTier?: string | null;
          priceValue: number;
          metadata?: Record<string, unknown>;
        }>;
      };

      if (!parsed.items?.length) {
        throw new Error("Pricebook JSON can phai co items");
      }

      await apiImportPricebook({ items: parsed.items });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Khong the import pricebook");
    } finally {
      setSavingPricebook(false);
    }
  }

  return (
    <MobileShell title="Admin catalog" subtitle="Quan ly style presets + pricebook cho bao gia nhanh">
      {error ? <p className="mb-3 text-sm text-destructive">{error}</p> : null}

      {loading ? (
        <Card>
          <CardContent>
            <p className="text-sm text-muted-foreground">Dang tai du lieu admin...</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Style presets</CardTitle>
              <CardDescription>
                Tao style de sales co the chon nhanh. Prompt template duoc version hoa.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <Field>
                  <FieldLabel>Ten style</FieldLabel>
                  <Input
                    value={styleForm.nameVi}
                    onChange={(event) => setStyleForm((current) => ({ ...current, nameVi: event.target.value }))}
                    placeholder="VD: Japandi sang"
                  />
                </Field>
                <Field>
                  <FieldLabel>Mo ta ngan</FieldLabel>
                  <Input
                    value={styleForm.descriptionVi}
                    onChange={(event) => setStyleForm((current) => ({ ...current, descriptionVi: event.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel>Prompt version</FieldLabel>
                  <Input
                    value={styleForm.promptVersion}
                    onChange={(event) => setStyleForm((current) => ({ ...current, promptVersion: event.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel>Prompt template</FieldLabel>
                  <Textarea
                    className="min-h-28"
                    value={styleForm.promptTemplate}
                    onChange={(event) => setStyleForm((current) => ({ ...current, promptTemplate: event.target.value }))}
                    placeholder="Mo ta vat lieu, palette mau, anh sang, bo cuc..."
                  />
                </Field>
              </FieldGroup>

              <div className="mt-4 space-y-2 rounded-lg border p-3">
                <p className="text-sm font-medium">Presets hien co</p>
                {styles.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Chua co style nao. Tao 3 style launch catalog o day.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {styles.map((style) => (
                      <Badge key={style.id} variant="outline">
                        {style.nameVi} ({style.promptVersion})
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
            <CardFooter className="justify-end">
              <Button disabled={savingStyle} onClick={handleCreateStyle}>
                {savingStyle ? "Dang luu..." : "Luu style preset"}
              </Button>
            </CardFooter>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Pricebook import</CardTitle>
              <CardDescription>
                Import JSON de cap nhat gia tier va add-ons. Bao gia nhanh se doc truc tiep bang nay.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Field>
                <FieldLabel>Pricebook JSON</FieldLabel>
                <Textarea className="min-h-44 font-mono text-xs" value={pricebookJson} onChange={(event) => setPricebookJson(event.target.value)} />
              </Field>

              <div className="mt-4 rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Tier</TableHead>
                      <TableHead>Gia</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pricebook.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-muted-foreground">
                          Chua co du lieu pricebook.
                        </TableCell>
                      </TableRow>
                    ) : (
                      pricebook.map((item) => (
                        <TableRow key={item.id ?? item.code}>
                          <TableCell>{item.code}</TableCell>
                          <TableCell>{item.itemType}</TableCell>
                          <TableCell>{item.packageTier || "-"}</TableCell>
                          <TableCell>{new Intl.NumberFormat("vi-VN").format(item.priceValue)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              <p className="mt-3 text-xs text-muted-foreground">Tong item: {pricebook.length} | Add-ons: {addonCount}</p>
            </CardContent>
            <CardFooter className="justify-end">
              <Button disabled={savingPricebook} onClick={handleImportPricebook}>
                {savingPricebook ? "Dang import..." : "Import pricebook"}
              </Button>
            </CardFooter>
          </Card>
        </div>
      )}
    </MobileShell>
  );
}
