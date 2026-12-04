"use client";

import { InfoIcon, TriangleAlertIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Label } from "@/components/ui/label";

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3" aria-label={title}>
      <h2 className="admin-section-title">{title}</h2>
      <Card>
        <CardContent className="flex flex-wrap items-start gap-6">{children}</CardContent>
      </Card>
    </section>
  );
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="w-56 space-y-1.5">
      <p className="admin-hint">{label}</p>
      {children}
    </div>
  );
}

/** The primitives in `components/ui`, each in its states. */
export function UiKitPrimitives() {
  const [method, setMethod] = useState("code");
  const [on, setOn] = useState(true);

  return (
    <div className="space-y-10">
      <Block title="Type styles">
        <div className="space-y-2">
          <p className="admin-page-title">Page title</p>
          <p className="admin-section-title">Section heading</p>
          <p className="admin-card-title">Card heading</p>
          <p className="admin-label">Label</p>
          <p className="admin-hint">Hint and metadata</p>
          <p className="admin-table-heading">Table heading</p>
          <p className="admin-kpi">1,248</p>
          <p className="admin-data">PL-001036 · RESEARCH2026 · $149.00</p>
        </div>
      </Block>

      <Block title="Buttons">
        <Button>Primary</Button>
        <Button variant="outline">Secondary</Button>
        <Button variant="ghost">Tertiary</Button>
        <Button variant="destructive">Destructive</Button>
        <Button disabled>Disabled</Button>
        <Button disabled>Saving…</Button>
      </Block>

      <Block title="Inputs">
        <Labelled label="Default">
          <Input aria-label="Default input" placeholder="Name" />
        </Labelled>
        <Labelled label="Disabled">
          <Input aria-label="Disabled input" disabled value="Cannot edit" readOnly />
        </Labelled>
        <Labelled label="Error">
          <Input aria-label="Input with error" aria-invalid="true" defaultValue="bad value" />
          <p role="alert" className="text-danger text-sm">
            Enter a valid value.
          </p>
        </Labelled>
        <Labelled label="Textarea">
          <Textarea aria-label="Textarea" placeholder="Description" />
        </Labelled>
        <Labelled label="Select">
          <Select defaultValue="all">
            <SelectTrigger aria-label="Select example">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="archived">Archived</SelectItem>
            </SelectContent>
          </Select>
        </Labelled>
        <Labelled label="Select, disabled">
          <Select disabled>
            <SelectTrigger aria-label="Disabled select">
              <SelectValue placeholder="Unavailable" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="x">X</SelectItem>
            </SelectContent>
          </Select>
        </Labelled>
      </Block>

      <Block title="Choices">
        <Labelled label="Switch">
          <div className="flex items-center gap-2">
            <Switch id="kit-switch" checked={on} onCheckedChange={setOn} />
            <Label htmlFor="kit-switch">{on ? "On" : "Off"}</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch id="kit-switch-off" disabled />
            <Label htmlFor="kit-switch-off">Disabled</Label>
          </div>
        </Labelled>
        <Labelled label="Checkbox">
          <div className="flex items-center gap-2">
            <Checkbox id="kit-check" defaultChecked />
            <Label htmlFor="kit-check">Featured</Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="kit-check-off" disabled />
            <Label htmlFor="kit-check-off">Disabled</Label>
          </div>
        </Labelled>
        <Labelled label="Radio group">
          <RadioGroup value={method} onValueChange={setMethod} aria-label="Discount method">
            <div className="flex items-center gap-2">
              <RadioGroupItem id="kit-radio-code" value="code" />
              <Label htmlFor="kit-radio-code">Code</Label>
            </div>
            <div className="flex items-center gap-2">
              <RadioGroupItem id="kit-radio-auto" value="auto" />
              <Label htmlFor="kit-radio-auto">Automatic</Label>
            </div>
          </RadioGroup>
        </Labelled>
        <Labelled label="Tooltip (hover or focus)">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline">Hover me</Button>
            </TooltipTrigger>
            <TooltipContent>A short explanation.</TooltipContent>
          </Tooltip>
        </Labelled>
      </Block>

      <Block title="Tabs">
        <Tabs defaultValue="one" className="w-full">
          <TabsList>
            <TabsTrigger value="one">First</TabsTrigger>
            <TabsTrigger value="two">Second</TabsTrigger>
            <TabsTrigger value="three" disabled>
              Disabled
            </TabsTrigger>
          </TabsList>
          <TabsContent value="one" className="text-sm">
            First panel.
          </TabsContent>
          <TabsContent value="two" className="text-sm">
            Second panel.
          </TabsContent>
        </Tabs>
      </Block>

      <Block title="Alerts">
        <div className="w-full space-y-3">
          <Alert tone="info">
            <InfoIcon aria-hidden="true" className="mt-0.5 size-4" />
            Info: a neutral note.
          </Alert>
          <Alert tone="success">Success: saved.</Alert>
          <Alert tone="warning">
            <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4" />
            Warning (amber): needs attention.
          </Alert>
          <Alert tone="danger" role="alert">
            Danger: something failed.
          </Alert>
        </div>
      </Block>

      <Block title="Card">
        <Card className="w-full max-w-md">
          <CardHeader>
            <div>
              <CardTitle>Card title</CardTitle>
              <CardDescription>A short description.</CardDescription>
            </div>
            <Button size="sm" variant="outline">
              Action
            </Button>
          </CardHeader>
          <CardContent className="text-sm">Card content.</CardContent>
          <CardFooter>
            <Button size="sm">Save</Button>
          </CardFooter>
        </Card>
      </Block>
    </div>
  );
}
