# Quick Reference - Modern UI Components

## Import Statements

```jsx
import Button from '../components/Button';
import Input from '../components/Input';
import Select from '../components/Select';
import Card from '../components/Card';
import Badge from '../components/Badge';
import Table from '../components/Table';
import Modal from '../components/Modal';
import SearchInput from '../components/SearchInput';
import FilterDropdown from '../components/FilterDropdown';
import Loading from '../components/Loading';
import { IconName } from 'lucide-react';
```

## Button

```jsx
<Button variant="primary" size="md" icon={Plus} loading disabled>
  Button Text
</Button>
```

**Variants**: `primary` `secondary` `success` `danger` `warning` `outline` `ghost`  
**Sizes**: `xs` `sm` `md` `lg` `xl`

## Input

```jsx
<Input
  label="Field Label"
  type="text"
  placeholder="Enter value"
  icon={Mail}
  required
  error="Error message"
  helpText="Helper text"
/>
```

## Select

```jsx
<Select
  label="Choose Option"
  options={[
    { value: '1', label: 'Option 1' },
    { value: '2', label: 'Option 2' }
  ]}
  required
  error="Error message"
/>
```

## Badge

```jsx
<Badge variant="success" size="md">Active</Badge>
```

**Variants**: `default` `primary` `success` `warning` `danger` `info`  
**Status**: `booked` `cancelled` `delayed` `ready` `inCart` `closed` `dropped` `test` `request` `returned` `inTransport` `inChecking`  
**Sizes**: `sm` `md` `lg`

## Card

```jsx
<Card 
  title="Card Title"
  subtitle="Subtitle"
  icon={Icon}
  action={<Button size="sm">Action</Button>}
  hover
  noPadding
>
  Content
</Card>
```

## Table

```jsx
<Table.Container>
  <Table>
    <Table.Header>
      <Table.Row>
        <Table.Head>Name</Table.Head>
        <Table.Head align="right">Amount</Table.Head>
      </Table.Row>
    </Table.Header>
    <Table.Body>
      <Table.Row hover>
        <Table.Cell>John</Table.Cell>
        <Table.Cell align="right">$100</Table.Cell>
      </Table.Row>
    </Table.Body>
  </Table>
</Table.Container>
```

## Modal

```jsx
<Modal
  isOpen={isOpen}
  onClose={handleClose}
  title="Modal Title"
  icon={Icon}
  size="md"
  footer={<>
    <Button variant="outline" onClick={handleClose}>Cancel</Button>
    <Button variant="primary">Save</Button>
  </>}
>
  Content
</Modal>
```

**Sizes**: `sm` `md` `lg` `xl` `full`

## SearchInput

```jsx
<SearchInput
  value={search}
  onChange={(e) => setSearch(e.target.value)}
  placeholder="Search..."
  onClear={() => setSearch('')}
/>
```

## FilterDropdown

```jsx
<FilterDropdown
  label="Filter"
  value={filter}
  onChange={(e) => setFilter(e.target.value)}
  options={options}
  icon={Filter}
/>
```

## Loading

```jsx
<Loading size="md" message="Loading..." fullScreen />
```

**Sizes**: `sm` `md` `lg`

## Color Classes

### Primary
- `bg-primary-600` `text-primary-600` `border-primary-600`
- `hover:bg-primary-700` `focus:ring-primary-500`

### Success
- `bg-success-600` `text-success-600` `border-success-600`

### Warning
- `bg-warning-500` `text-warning-500` `border-warning-500`

### Danger
- `bg-danger-600` `text-danger-600` `border-danger-600`

### Gray
- `bg-gray-50` `text-gray-900` `border-gray-200`

## Common Utilities

```jsx
// Spacing
className="p-4 px-6 py-4 m-4 mx-6 my-4 space-y-4 gap-4"

// Layout
className="flex items-center justify-between"
className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3"

// Text
className="text-sm font-medium text-gray-700"
className="text-lg font-semibold text-gray-900"

// Shadows
className="shadow-sm shadow-md shadow-lg"

// Borders
className="border border-gray-200 rounded-md rounded-lg"

// Transitions
className="transition-all duration-200"
className="hover:bg-gray-100 focus:ring-2 focus:ring-primary-500"
```

## Icons

```jsx
import { Home, User, Settings, Mail, Plus, Edit, Trash2 } from 'lucide-react';

<Home className="w-5 h-5 text-gray-500" />
```

**Sizes**: `w-4 h-4` (16px), `w-5 h-5` (20px), `w-6 h-6` (24px)

## Responsive

```jsx
className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
className="hidden md:block"
className="flex flex-col md:flex-row"
```

**Breakpoints**: `sm:640px` `md:768px` `lg:1024px` `xl:1280px` `2xl:1536px`

---

**For detailed documentation, see**: [MODERN_DESIGN_SYSTEM.md](MODERN_DESIGN_SYSTEM.md)  
**For live examples, visit**: `/design-system`
