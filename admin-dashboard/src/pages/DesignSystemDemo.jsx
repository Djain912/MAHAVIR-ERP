/**
 * Design System Demo Page
 * Showcases all modern UI components
 */

import React, { useState } from 'react';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Select from '../components/Select';
import Badge from '../components/Badge';
import Table from '../components/Table';
import Modal from '../components/Modal';
import SearchInput from '../components/SearchInput';
import FilterDropdown from '../components/FilterDropdown';
import Loading from '../components/Loading';
import { 
  Plus, Download, Upload, Edit, Trash2, Eye, Search, 
  Filter, Mail, User, Lock, Calendar, Package 
} from 'lucide-react';

const DesignSystemDemo = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterValue, setFilterValue] = useState('');

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Design System Demo</h1>
        <p className="text-gray-600 mt-2">
          Modern, minimal UI components for Mahavir ERP
        </p>
      </div>

      {/* Buttons Section */}
      <Card title="Buttons" subtitle="Various button styles and states">
        <div className="space-y-6">
          {/* Primary Buttons */}
          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-3">Primary Variants</h4>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary">Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="success">Success</Button>
              <Button variant="danger">Danger</Button>
              <Button variant="warning">Warning</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
            </div>
          </div>

          {/* With Icons */}
          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-3">With Icons</h4>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" icon={Plus}>Create New</Button>
              <Button variant="secondary" icon={Download}>Export</Button>
              <Button variant="success" icon={Upload}>Upload</Button>
              <Button variant="outline" icon={Edit}>Edit</Button>
              <Button variant="danger" icon={Trash2}>Delete</Button>
            </div>
          </div>

          {/* Sizes */}
          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-3">Sizes</h4>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="xs" variant="primary">Extra Small</Button>
              <Button size="sm" variant="primary">Small</Button>
              <Button size="md" variant="primary">Medium</Button>
              <Button size="lg" variant="primary">Large</Button>
              <Button size="xl" variant="primary">Extra Large</Button>
            </div>
          </div>

          {/* States */}
          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-3">States</h4>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" loading>Loading</Button>
              <Button variant="primary" disabled>Disabled</Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Badges Section */}
      <Card title="Badges" subtitle="Status indicators and labels">
        <div className="space-y-4">
          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-3">Standard Variants</h4>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">Default</Badge>
              <Badge variant="primary">Primary</Badge>
              <Badge variant="success">Success</Badge>
              <Badge variant="warning">Warning</Badge>
              <Badge variant="danger">Danger</Badge>
              <Badge variant="info">Info</Badge>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-3">Status Badges (Matching Reference)</h4>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="booked">Booked</Badge>
              <Badge variant="cancelled">Cancelled</Badge>
              <Badge variant="delayed">Delayed</Badge>
              <Badge variant="ready">Ready to pickup</Badge>
              <Badge variant="inCart">In Cart</Badge>
              <Badge variant="closed">Closed</Badge>
              <Badge variant="dropped">Dropped</Badge>
              <Badge variant="test">Test</Badge>
              <Badge variant="request">Request</Badge>
              <Badge variant="returned">Returned</Badge>
              <Badge variant="inTransport">In transport</Badge>
              <Badge variant="inChecking">In checking</Badge>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-3">Sizes</h4>
            <div className="flex flex-wrap items-center gap-2">
              <Badge size="sm" variant="primary">Small</Badge>
              <Badge size="md" variant="primary">Medium</Badge>
              <Badge size="lg" variant="primary">Large</Badge>
            </div>
          </div>
        </div>
      </Card>

      {/* Form Elements */}
      <Card title="Form Elements" subtitle="Input fields and dropdowns">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Input
            label="Email Address"
            type="email"
            placeholder="john@example.com"
            icon={Mail}
            helpText="We'll never share your email"
          />
          <Input
            label="Full Name"
            placeholder="John Doe"
            icon={User}
            required
          />
          <Input
            label="Password"
            type="password"
            placeholder="Enter password"
            icon={Lock}
          />
          <Input
            label="With Error"
            placeholder="Enter value"
            error="This field is required"
          />
          <Select
            label="Status"
            options={[
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
              { value: 'pending', label: 'Pending' }
            ]}
            required
          />
          <Select
            label="Department"
            options={[
              { value: 'sales', label: 'Sales' },
              { value: 'support', label: 'Support' },
              { value: 'dev', label: 'Development' }
            ]}
          />
        </div>
      </Card>

      {/* Search and Filters */}
      <Card title="Search & Filters" subtitle="Search inputs and filter dropdowns">
        <div className="space-y-4">
          <SearchInput
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search orders, customers, products..."
            onClear={() => setSearchTerm('')}
          />
          <div className="flex flex-wrap items-center gap-3">
            <FilterDropdown
              label="Date range"
              value={filterValue}
              onChange={(e) => setFilterValue(e.target.value)}
              options={[
                { value: 'today', label: 'Today' },
                { value: 'week', label: 'This Week' },
                { value: 'month', label: 'This Month' }
              ]}
              icon={Calendar}
            />
            <FilterDropdown
              label="Status"
              value={filterValue}
              onChange={(e) => setFilterValue(e.target.value)}
              options={[
                { value: 'all', label: 'All Status' },
                { value: 'active', label: 'Active' },
                { value: 'pending', label: 'Pending' }
              ]}
              icon={Filter}
            />
            <FilterDropdown
              label="Department"
              value={filterValue}
              onChange={(e) => setFilterValue(e.target.value)}
              options={[
                { value: 'all', label: 'All Departments' },
                { value: 'sales', label: 'Sales' },
                { value: 'support', label: 'Support' }
              ]}
            />
          </div>
        </div>
      </Card>

      {/* Tables */}
      <Card title="Tables" subtitle="Data tables with modern styling">
        <Table.Container>
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>Order ID</Table.Head>
                <Table.Head>Customer</Table.Head>
                <Table.Head>Products</Table.Head>
                <Table.Head>Status</Table.Head>
                <Table.Head align="right">Amount</Table.Head>
                <Table.Head align="center">Actions</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              <Table.Row hover>
                <Table.Cell className="font-medium">ORD-001</Table.Cell>
                <Table.Cell>John Doe</Table.Cell>
                <Table.Cell>Coca-Cola 2L x 12</Table.Cell>
                <Table.Cell>
                  <Badge variant="booked">Booked</Badge>
                </Table.Cell>
                <Table.Cell align="right" className="font-mono">$1,250.00</Table.Cell>
                <Table.Cell align="center">
                  <div className="flex items-center justify-center gap-2">
                    <button className="text-gray-400 hover:text-primary-600 transition-colors">
                      <Eye className="w-4 h-4" />
                    </button>
                    <button className="text-gray-400 hover:text-primary-600 transition-colors">
                      <Edit className="w-4 h-4" />
                    </button>
                    <button className="text-gray-400 hover:text-danger-600 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </Table.Cell>
              </Table.Row>
              <Table.Row hover>
                <Table.Cell className="font-medium">ORD-002</Table.Cell>
                <Table.Cell>Jane Smith</Table.Cell>
                <Table.Cell>Sprite 1.5L x 24</Table.Cell>
                <Table.Cell>
                  <Badge variant="ready">Ready to pickup</Badge>
                </Table.Cell>
                <Table.Cell align="right" className="font-mono">$890.00</Table.Cell>
                <Table.Cell align="center">
                  <div className="flex items-center justify-center gap-2">
                    <button className="text-gray-400 hover:text-primary-600 transition-colors">
                      <Eye className="w-4 h-4" />
                    </button>
                    <button className="text-gray-400 hover:text-primary-600 transition-colors">
                      <Edit className="w-4 h-4" />
                    </button>
                    <button className="text-gray-400 hover:text-danger-600 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </Table.Cell>
              </Table.Row>
              <Table.Row hover>
                <Table.Cell className="font-medium">ORD-003</Table.Cell>
                <Table.Cell>Bob Johnson</Table.Cell>
                <Table.Cell>Fanta 2L x 6</Table.Cell>
                <Table.Cell>
                  <Badge variant="cancelled">Cancelled</Badge>
                </Table.Cell>
                <Table.Cell align="right" className="font-mono">$320.00</Table.Cell>
                <Table.Cell align="center">
                  <div className="flex items-center justify-center gap-2">
                    <button className="text-gray-400 hover:text-primary-600 transition-colors">
                      <Eye className="w-4 h-4" />
                    </button>
                    <button className="text-gray-400 hover:text-primary-600 transition-colors">
                      <Edit className="w-4 h-4" />
                    </button>
                    <button className="text-gray-400 hover:text-danger-600 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </Table.Cell>
              </Table.Row>
            </Table.Body>
          </Table>
        </Table.Container>
      </Card>

      {/* Modal */}
      <Card title="Modals" subtitle="Dialog boxes and overlays">
        <Button variant="primary" onClick={() => setIsModalOpen(true)}>
          Open Modal
        </Button>

        <Modal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title="Example Modal"
          icon={Package}
          size="md"
          footer={
            <>
              <Button variant="outline" onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={() => setIsModalOpen(false)}>
                Save Changes
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <p className="text-gray-600">
              This is a modern, clean modal dialog with a header, content area, and footer.
            </p>
            <Input
              label="Example Field"
              placeholder="Enter something..."
            />
            <Select
              label="Choose Option"
              options={[
                { value: '1', label: 'Option 1' },
                { value: '2', label: 'Option 2' }
              ]}
            />
          </div>
        </Modal>
      </Card>

      {/* Loading States */}
      <Card title="Loading States" subtitle="Loading spinners and indicators">
        <div className="space-y-6">
          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-3">Sizes</h4>
            <div className="flex items-center gap-8">
              <Loading size="sm" message="" />
              <Loading size="md" message="" />
              <Loading size="lg" message="" />
            </div>
          </div>
          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-3">With Message</h4>
            <Loading message="Loading data..." />
          </div>
        </div>
      </Card>

      {/* Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card 
          title="Total Orders" 
          icon={Package}
          hover
        >
          <div className="mt-2">
            <div className="text-3xl font-bold text-gray-900">1,234</div>
            <p className="text-sm text-success-600 mt-1">+12% from last month</p>
          </div>
        </Card>
        <Card 
          title="Revenue" 
          icon={DollarSign}
          hover
        >
          <div className="mt-2">
            <div className="text-3xl font-bold text-gray-900">$45,678</div>
            <p className="text-sm text-success-600 mt-1">+8% from last month</p>
          </div>
        </Card>
        <Card 
          title="Customers" 
          icon={User}
          hover
        >
          <div className="mt-2">
            <div className="text-3xl font-bold text-gray-900">456</div>
            <p className="text-sm text-danger-600 mt-1">-3% from last month</p>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default DesignSystemDemo;
