# Mahavir ERP - Modern Design System

## Overview
This document outlines the modern, minimal design system implemented for the Mahavir ERP application. The design focuses on clean aesthetics, excellent readability, and smooth user interactions.

## Design Principles

### 1. **Minimalism**
- Clean interfaces with ample white space
- Purposeful use of colors and shadows
- Remove visual clutter

### 2. **Consistency**
- Uniform component styling across all pages
- Consistent spacing, colors, and typography
- Predictable interactions

### 3. **Accessibility**
- High contrast text for readability
- Clear focus states
- Semantic HTML
- Keyboard navigation support

### 4. **Responsiveness**
- Mobile-first approach
- Fluid layouts
- Adaptive components

## Color Palette

### Primary Colors
- **Primary-600**: `#2563eb` - Main brand color for buttons, links, active states
- **Primary-700**: `#1d4ed8` - Hover states
- **Primary-500**: `#3b82f6` - Focus rings
- **Primary-100**: `#dbeafe` - Light backgrounds
- **Primary-50**: `#eff6ff` - Very light backgrounds

### Status Colors
- **Success**: `#22c55e` - Positive actions, completed states
- **Warning**: `#f59e0b` - Warnings, pending states
- **Danger**: `#ef4444` - Errors, destructive actions
- **Info**: `#3b82f6` - Information, neutral actions

### Neutral Colors
- **Gray-900**: `#111827` - Primary text
- **Gray-600**: `#4b5563` - Secondary text
- **Gray-400**: `#9ca3af` - Placeholder text
- **Gray-200**: `#e5e7eb` - Borders
- **Gray-50**: `#f9fafb` - Background

## Typography

### Font Family
- **Sans**: Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Arial, sans-serif
- **Mono**: JetBrains Mono, Fira Code, Courier New, monospace

### Font Sizes
- **xs**: 0.75rem (12px)
- **sm**: 0.875rem (14px)
- **base**: 1rem (16px)
- **lg**: 1.125rem (18px)
- **xl**: 1.25rem (20px)
- **2xl**: 1.5rem (24px)

### Font Weights
- **normal**: 400
- **medium**: 500
- **semibold**: 600
- **bold**: 700

## Spacing System

We use Tailwind's default 4px-based spacing scale:
- **1**: 0.25rem (4px)
- **2**: 0.5rem (8px)
- **3**: 0.75rem (12px)
- **4**: 1rem (16px)
- **6**: 1.5rem (24px)
- **8**: 2rem (32px)

## Component Library

### Buttons

```jsx
import Button from './components/Button';

// Usage
<Button variant="primary" size="md">Primary Button</Button>
<Button variant="secondary">Secondary Button</Button>
<Button variant="outline">Outline Button</Button>
<Button variant="danger" loading>Loading...</Button>
```

**Variants:**
- `primary` - Main actions (blue)
- `secondary` - Secondary actions (gray)
- `success` - Positive actions (green)
- `danger` - Destructive actions (red)
- `warning` - Caution actions (yellow)
- `outline` - Subtle actions
- `ghost` - Very subtle actions

**Sizes:**
- `xs` - Extra small
- `sm` - Small
- `md` - Medium (default)
- `lg` - Large
- `xl` - Extra large

### Input Fields

```jsx
import Input from './components/Input';

// Usage
<Input
  label="Email Address"
  type="email"
  placeholder="Enter your email"
  required
  error="This field is required"
  helpText="We'll never share your email"
/>
```

**Props:**
- `label` - Field label
- `type` - Input type (text, email, password, etc.)
- `placeholder` - Placeholder text
- `required` - Required field indicator
- `error` - Error message
- `helpText` - Helper text below input
- `icon` - Lucide icon component
- `disabled` - Disabled state

### Select Dropdown

```jsx
import Select from './components/Select';

// Usage
<Select
  label="Choose Status"
  options={[
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' }
  ]}
  required
/>
```

### Badges

```jsx
import Badge from './components/Badge';

// Usage
<Badge variant="success">Active</Badge>
<Badge variant="warning">Pending</Badge>
<Badge variant="danger">Cancelled</Badge>
<Badge variant="booked">Booked</Badge>
```

**Variants:**
- `default`, `primary`, `success`, `warning`, `danger`, `info`
- Status-specific: `booked`, `cancelled`, `delayed`, `ready`, etc.

### Cards

```jsx
import Card from './components/Card';

// Usage
<Card 
  title="Card Title"
  subtitle="Optional subtitle"
  icon={Icon}
  action={<Button size="sm">Action</Button>}
  hover
>
  Card content here
</Card>
```

### Tables

```jsx
import Table from './components/Table';

// Usage
<Table.Container>
  <Table>
    <Table.Header>
      <Table.Row>
        <Table.Head>Name</Table.Head>
        <Table.Head align="right">Amount</Table.Head>
      </Table.Row>
    </Table.Header>
    <Table.Body>
      <Table.Row>
        <Table.Cell>John Doe</Table.Cell>
        <Table.Cell align="right">$100.00</Table.Cell>
      </Table.Row>
    </Table.Body>
  </Table>
</Table.Container>
```

### Modals

```jsx
import Modal from './components/Modal';

// Usage
<Modal
  isOpen={isOpen}
  onClose={handleClose}
  title="Modal Title"
  icon={Icon}
  size="md"
  footer={
    <>
      <Button variant="outline" onClick={handleClose}>Cancel</Button>
      <Button variant="primary" onClick={handleSubmit}>Submit</Button>
    </>
  }
>
  Modal content here
</Modal>
```

**Sizes:**
- `sm` - 28rem (448px)
- `md` - 42rem (672px)
- `lg` - 56rem (896px)
- `xl` - 72rem (1152px)
- `full` - 90rem (1440px)

### Search Input

```jsx
import SearchInput from './components/SearchInput';

// Usage
<SearchInput
  value={searchTerm}
  onChange={(e) => setSearchTerm(e.target.value)}
  placeholder="Search orders..."
  onClear={() => setSearchTerm('')}
/>
```

### Filter Dropdown

```jsx
import FilterDropdown from './components/FilterDropdown';

// Usage
<FilterDropdown
  label="Status"
  value={status}
  onChange={(e) => setStatus(e.target.value)}
  options={statusOptions}
  icon={Filter}
/>
```

## Icons

We use [Lucide React](https://lucide.dev) for icons:

```jsx
import { Home, User, Settings, Mail } from 'lucide-react';

<Home className="w-5 h-5 text-gray-500" />
```

**Common sizes:**
- `w-4 h-4` - Small icons (16px)
- `w-5 h-5` - Default icons (20px)
- `w-6 h-6` - Large icons (24px)

## Layout Structure

### Sidebar Navigation
- Modern collapsible sidebar
- Active state indication with left border
- Smooth transitions
- Tooltip on hover when collapsed

### Top Header
- Page title
- Status indicators
- Quick actions

### Main Content Area
- Clean background
- Proper padding
- Responsive layout

## Shadows

- **sm**: `0 1px 2px 0 rgba(0, 0, 0, 0.05)` - Subtle elevation
- **DEFAULT**: `0 1px 3px 0 rgba(0, 0, 0, 0.1)` - Cards
- **md**: `0 4px 6px -1px rgba(0, 0, 0, 0.1)` - Elevated cards
- **lg**: `0 10px 15px -3px rgba(0, 0, 0, 0.1)` - Modals
- **xl**: `0 20px 25px -5px rgba(0, 0, 0, 0.1)` - High elevation

## Border Radius

- **sm**: 0.25rem (4px)
- **DEFAULT**: 0.375rem (6px)
- **md**: 0.5rem (8px)
- **lg**: 0.75rem (12px)
- **xl**: 1rem (16px)
- **full**: 9999px - Pills, avatars

## Animations

### Transitions
All interactive elements use `transition-all duration-200` for smooth state changes.

### Hover States
- Buttons: Slightly darker shade
- Cards: Shadow elevation increase
- Links: Color change
- Icons: Color change

### Focus States
- 2px ring with primary color
- 2px offset for better visibility
- `focus:outline-none` on all interactive elements

## Best Practices

### Do's ✅
- Use consistent spacing (multiples of 4px)
- Maintain color consistency
- Use semantic HTML
- Add hover and focus states
- Include loading states
- Provide error states
- Use proper typography hierarchy

### Don'ts ❌
- Don't use arbitrary values unless necessary
- Don't mix color systems
- Don't forget mobile responsiveness
- Don't skip accessibility features
- Don't use too many colors
- Don't overcomplicate layouts

## Responsive Breakpoints

```css
sm: 640px   /* Mobile landscape */
md: 768px   /* Tablet */
lg: 1024px  /* Desktop */
xl: 1280px  /* Large desktop */
2xl: 1536px /* Extra large */
```

## Example Usage

### A Complete Page Layout

```jsx
import Card from '../components/Card';
import Button from '../components/Button';
import Table from '../components/Table';
import Badge from '../components/Badge';
import SearchInput from '../components/SearchInput';
import { Plus, Download } from 'lucide-react';

function OrdersPage() {
  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Orders</h1>
          <p className="text-sm text-gray-600 mt-1">Manage and track all orders</p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" icon={Download}>
            Export
          </Button>
          <Button variant="primary" icon={Plus}>
            Create Order
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <div className="flex items-center gap-4">
          <SearchInput 
            placeholder="Search orders..." 
            className="flex-1"
          />
          {/* Add filter dropdowns here */}
        </div>
      </Card>

      {/* Orders Table */}
      <Table.Container>
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>Order ID</Table.Head>
              <Table.Head>Customer</Table.Head>
              <Table.Head>Status</Table.Head>
              <Table.Head align="right">Amount</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            <Table.Row>
              <Table.Cell>ORD-001</Table.Cell>
              <Table.Cell>John Doe</Table.Cell>
              <Table.Cell>
                <Badge variant="booked">Booked</Badge>
              </Table.Cell>
              <Table.Cell align="right">$1,250.00</Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table>
      </Table.Container>
    </div>
  );
}
```

## Maintenance

### Adding New Colors
Update `tailwind.config.js` and add to this documentation.

### Adding New Components
1. Create component in `/components`
2. Follow existing patterns
3. Add to this documentation
4. Include usage examples

### Updating Styles
1. Update Tailwind classes
2. Test responsiveness
3. Check dark mode (if implemented)
4. Update documentation

## Support

For questions or issues with the design system, contact the development team or refer to:
- [Tailwind CSS Documentation](https://tailwindcss.com/docs)
- [Lucide Icons](https://lucide.dev)
- Internal component documentation

---

**Version**: 1.0.0  
**Last Updated**: December 2025  
**Maintained by**: Mahavir ERP Development Team
