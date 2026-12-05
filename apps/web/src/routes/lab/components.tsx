import { useState } from 'react'

import {
  Button,
  CheckIcon,
  Checkbox,
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerTitle,
  DrawerTrigger,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldRow,
  Input,
  PlusIcon,
  Progress,
  ProgressLabel,
  ProgressValue,
  RadioCard,
  RadioGroup,
  RingIcon,
  ScrollArea,
  Separator,
  Switch,
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
  Textarea,
  Toggle,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  useToast,
} from '@/ui'

import { LabCaption, LabSection } from './section'

function Buttons() {
  return (
    <LabSection id="lab-button" title="Button">
      <LabCaption>primary · SITCON calls to action only</LabCaption>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary">Join SITCON</Button>
        <Button variant="primary" size="lg">
          Join SITCON
        </Button>
        <Button variant="primary" disabled>
          Disabled
        </Button>
      </div>
      <LabCaption>accent · a screen's main action that is not a SITCON call to action</LabCaption>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="accent">Start</Button>
        <Button variant="accent" size="lg">
          Start
        </Button>
        <Button variant="accent" disabled>
          Disabled
        </Button>
      </div>
      <LabCaption>secondary · ghost · icon</LabCaption>
      <div className="flex flex-wrap items-center gap-3">
        <Button>Secondary</Button>
        <Button disabled>Disabled</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="ghost" disabled>
          Disabled
        </Button>
        <Button size="icon" aria-label="Add">
          <PlusIcon />
        </Button>
        <Button size="icon" variant="ghost" aria-label="Ring">
          <RingIcon />
        </Button>
      </div>
    </LabSection>
  )
}

function Choices() {
  const [answer, setAnswer] = useState<unknown>('b')
  return (
    <>
      <LabSection id="lab-toggle" title="Toggle · Switch · Checkbox">
        <div className="flex flex-wrap gap-3">
          <Toggle defaultPressed>
            <CheckIcon /> Languages
          </Toggle>
          <Toggle>Commit hours</Toggle>
          <Toggle disabled>Disabled</Toggle>
        </div>
        <div className="flex flex-col gap-4">
          <Field>
            <FieldRow spread>
              Share repo count
              <Switch defaultChecked />
            </FieldRow>
          </Field>
          <Field>
            <FieldRow spread>
              Share streak
              <Switch />
            </FieldRow>
          </Field>
          <Field disabled>
            <FieldRow spread>
              Disabled
              <Switch />
            </FieldRow>
          </Field>
        </div>
        <div className="flex flex-col gap-4">
          <Field>
            <FieldRow>
              <Checkbox defaultChecked />
              Include private activity counts
            </FieldRow>
          </Field>
          <Field>
            <FieldRow>
              <Checkbox />
              Show on the wall
            </FieldRow>
          </Field>
          <Field disabled>
            <FieldRow>
              <Checkbox />
              Disabled
            </FieldRow>
          </Field>
        </div>
      </LabSection>
      <LabSection id="lab-radio" title="RadioGroup · cards">
        <RadioGroup aria-labelledby="lab-radio" value={answer} onValueChange={setAnswer}>
          <RadioCard value="a" label="Tabs" hint="Width 4" />
          <RadioCard value="b" label="Spaces" hint="Width 2" />
          <RadioCard value="c" label="Whatever the linter says" />
          <RadioCard value="d" label="Disabled" disabled />
        </RadioGroup>
      </LabSection>
    </>
  )
}

function Overlays() {
  const toast = useToast()
  return (
    <LabSection id="lab-overlay" title="Dialog · Drawer · Toast · Tooltip">
      <div className="flex flex-wrap gap-3">
        <Dialog>
          <DialogTrigger render={<Button />}>Open dialog</DialogTrigger>
          <DialogContent closeLabel="Close">
            <DialogTitle>Delete your entry?</DialogTitle>
            <DialogDescription>
              Your card leaves the wall. The string on your device stays.
            </DialogDescription>
            <DialogFooter>
              <DialogClose render={<Button variant="ghost" />}>Keep</DialogClose>
              <DialogClose render={<Button />}>Delete</DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Drawer>
          <DrawerTrigger render={<Button />}>Open drawer</DrawerTrigger>
          <DrawerContent>
            <DrawerTitle>Share card</DrawerTitle>
            <DrawerDescription>Swipe down, tap outside or press Esc to close.</DrawerDescription>
            <div className="flex flex-col gap-3">
              <Button>Save image</Button>
              <Button>Copy link</Button>
            </div>
            <DrawerFooter>
              <DrawerClose render={<Button variant="ghost" />}>Done</DrawerClose>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>
        <Button onClick={() => toast.add({ title: 'Copied' })}>Show toast</Button>
        <Tooltip>
          <TooltipTrigger render={<Button size="icon" aria-label="What is SC42" />}>
            <RingIcon />
          </TooltipTrigger>
          <TooltipContent>Your year, encoded on your device</TooltipContent>
        </Tooltip>
      </div>
    </LabSection>
  )
}

function Feedback() {
  const [value, setValue] = useState(42)
  return (
    <LabSection id="lab-progress" title="Progress">
      <Progress value={value}>
        <div className="flex justify-between">
          <ProgressLabel>Uploading</ProgressLabel>
          <ProgressValue />
        </div>
      </Progress>
      <Progress value={100} tone="lavender" aria-label="Act two" />
      <Progress value={24} tone="signal" aria-label="Act three" />
      <Progress value={null} tone="cream" aria-label="Indeterminate" />
      <div className="flex gap-3">
        <Button onClick={() => setValue((v) => Math.max(0, v - 20))}>-20</Button>
        <Button onClick={() => setValue((v) => Math.min(100, v + 20))}>+20</Button>
      </div>
    </LabSection>
  )
}

function Fields() {
  return (
    <LabSection id="lab-field" title="Field · Input · Textarea">
      <Field>
        <FieldLabel>Nickname</FieldLabel>
        <Input placeholder="octocat" />
        <FieldDescription>Shown on your card.</FieldDescription>
      </Field>
      <Field invalid>
        <FieldLabel>Invalid</FieldLabel>
        <Input defaultValue="SC42.0.???" />
        <FieldError match>That string is not from this year.</FieldError>
      </Field>
      <Field disabled>
        <FieldLabel>Disabled</FieldLabel>
        <Input placeholder="Locked" />
      </Field>
      <Field>
        <FieldLabel>Paste your string</FieldLabel>
        <Textarea placeholder="SC42.1." spellCheck={false} />
      </Field>
    </LabSection>
  )
}

function Disclosure() {
  return (
    <LabSection id="lab-collapsible" title="Collapsible · Tabs · ScrollArea · Separator">
      <Collapsible>
        <CollapsibleTrigger>What is inside the string?</CollapsibleTrigger>
        <CollapsiblePanel>
          Counts and buckets only: no code, no paths, no repo names, no tokens.
        </CollapsiblePanel>
      </Collapsible>
      <Collapsible defaultOpen>
        <CollapsibleTrigger>Open by default</CollapsibleTrigger>
        <CollapsiblePanel>Decoded fields would list here.</CollapsiblePanel>
      </Collapsible>
      <Separator />
      <Tabs defaultValue="a">
        <TabsList>
          <TabsTab value="a">Card A</TabsTab>
          <TabsTab value="b">Card B</TabsTab>
          <TabsTab value="c">Card C</TabsTab>
        </TabsList>
        <TabsPanel value="a">Planet horizon</TabsPanel>
        <TabsPanel value="b">Orbit around a planet</TabsPanel>
        <TabsPanel value="c">Black hole swirl</TabsPanel>
      </Tabs>
      <Separator dashed />
      <div className="h-40 overflow-hidden rounded-md border border-cream-line">
        <ScrollArea>
          <ol
            className="flex flex-col gap-2 p-4 text-base tabular-nums"
            aria-label="Scrollable list"
          >
            {Array.from({ length: 24 }, (_, i) => (
              <li key={i}>Story {String(i + 1).padStart(2, '0')}</li>
            ))}
          </ol>
        </ScrollArea>
      </div>
    </LabSection>
  )
}

export function ComponentGallery() {
  return (
    <>
      <Buttons />
      <Choices />
      <Overlays />
      <Feedback />
      <Fields />
      <Disclosure />
    </>
  )
}
