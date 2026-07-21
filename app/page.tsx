import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-background px-3 py-6 sm:px-6">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
        <Card className="overflow-hidden border-none bg-gradient-to-br from-indigo-600 to-indigo-500 text-white ring-0">
          <CardHeader>
            <Badge variant="secondary" className="w-fit border-white/20 bg-white/20 text-white">
              Vietnam Sales Copilot
            </Badge>
            <CardTitle className="text-2xl sm:text-3xl">AI Interior Proposal Engine</CardTitle>
            <CardDescription className="text-indigo-100">
              Từ chat Zalo + floor plan đến render concept + quick quote + PDF proposal trong một workspace.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button nativeButton={false} render={<Link href="/projects" />} variant="secondary">
              Bắt đầu với Projects
            </Button>
            <Button
              nativeButton={false}
              render={<Link href="/admin" />}
              variant="outline"
              className="border-white/40 text-white hover:bg-white/10"
            >
              Quản lý Style và Pricebook
            </Button>
          </CardContent>
        </Card>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>1. Intake AI</CardTitle>
              <CardDescription>Parse chat + floorplan, tạo missing-question checklist.</CardDescription>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>2. Render Concept</CardTitle>
              <CardDescription>Generate 4 room types theo preset + reference + free text edits.</CardDescription>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>3. Proposal Export</CardTitle>
              <CardDescription>Tính quote nhanh và xuất PDF để sales tải về gửi thủ công.</CardDescription>
            </CardHeader>
          </Card>
        </div>
      </div>
    </main>
  );
}
