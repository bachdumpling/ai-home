import type { ReactNode } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function MobileShell({
  title,
  subtitle,
  rightSlot,
  children
}: {
  title: string;
  subtitle?: string;
  rightSlot?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto w-full max-w-7xl">
        <header className="sticky top-0 z-20 border-b bg-background/95 px-3 py-3 backdrop-blur sm:px-4">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">Sales Copilot</Badge>
                <span className="text-xs text-muted-foreground">v1 mobile-first</span>
              </div>
              <h1 className="mt-1 truncate text-base font-semibold sm:text-lg">{title}</h1>
              {subtitle ? <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{subtitle}</p> : null}
            </div>
            {rightSlot}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <Button nativeButton={false} render={<Link href="/projects" />} variant="outline" size="sm">
              Dự án
            </Button>
            <Button nativeButton={false} render={<Link href="/admin" />} variant="outline" size="sm">
              Quản trị
            </Button>
          </div>
        </header>
        <div className="px-3 py-4 pb-20 sm:px-4 sm:pb-10">{children}</div>
      </div>
    </main>
  );
}
